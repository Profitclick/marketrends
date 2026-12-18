-- More than one pilot identity over time; history of the first pilot is untouched.
ALTER TABLE public.editorial_pilot DROP CONSTRAINT editorial_pilot_pkey;
ALTER TABLE public.editorial_pilot DROP CONSTRAINT editorial_pilot_singleton_check;
ALTER TABLE public.editorial_pilot ADD PRIMARY KEY (id);
ALTER TABLE public.editorial_pilot ALTER COLUMN id SET DEFAULT gen_random_uuid();
COMMENT ON COLUMN public.editorial_pilot.singleton IS 'DEPRECATED: pilots are identified by id; overlap is prevented by editorial_pilot_no_overlap';

ALTER TABLE public.editorial_pilot
  ADD COLUMN source_prefixes text[] NOT NULL DEFAULT '{}',
  ADD COLUMN max_published_per_24h integer NOT NULL DEFAULT 1,
  ADD COLUMN content_profile text NOT NULL DEFAULT 'standard';
COMMENT ON COLUMN public.editorial_pilot.source_prefixes IS 'Source allowlist: lower-case "host/path-prefix" values a source page must start with. Empty allows nothing.';

-- The first pilot was authorised for SSB only.
UPDATE public.editorial_pilot SET source_prefixes = ARRAY['ssb.no/']
 WHERE id = '8939eb30-2abe-4e16-91e2-3c44071eb8a6';

ALTER TABLE public.editorial_pilot
  ADD CONSTRAINT editorial_pilot_max_published_check CHECK (max_published_per_24h BETWEEN 1 AND 2),
  ADD CONSTRAINT editorial_pilot_content_profile_check CHECK (content_profile IN ('standard', 'short_news')),
  ADD CONSTRAINT editorial_pilot_source_prefixes_check CHECK (cardinality(source_prefixes) <= 3 AND array_position(source_prefixes, NULL) IS NULL),
  ADD CONSTRAINT editorial_pilot_no_overlap EXCLUDE USING gist (tstzrange(authorized_at, expires_at) WITH &&);

-- What a run may read about its pilot. Service role only.
CREATE OR REPLACE FUNCTION public.editorial_pilot_scope(_pilot_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'pilot_id', p.id,
    'source_prefixes', to_jsonb(p.source_prefixes),
    'max_published_per_24h', p.max_published_per_24h,
    'content_profile', p.content_profile,
    'expires_at', p.expires_at,
    'active', p.killed_at IS NULL AND p.authorized_at <= clock_timestamp() AND p.expires_at > clock_timestamp())
    FROM public.editorial_pilot p WHERE p.id = _pilot_id;
$function$;
REVOKE ALL ON FUNCTION public.editorial_pilot_scope(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.editorial_pilot_scope(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_editorial_pilot_attempt(_pilot_id uuid, _run_id uuid, _source_url text, _estimated_credits numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  pilot public.editorial_pilot%ROWTYPE;
  checked_at timestamptz;
  key text;
  spent numeric;
  attempt uuid;
BEGIN
  IF _pilot_id IS NULL OR _run_id IS NULL OR _source_url IS NULL THEN
    RAISE EXCEPTION 'invalid_pilot_request';
  END IF;
  -- Unknown cost blocks generation.
  IF _estimated_credits IS NULL OR _estimated_credits <= 0 OR _estimated_credits > 0.5 THEN
    RAISE EXCEPTION 'unknown_cost';
  END IF;
  key := public.editorial_source_key(_source_url);
  IF key IS NULL THEN
    RAISE EXCEPTION 'invalid_source_url';
  END IF;

  PERFORM pg_advisory_xact_lock(74321, 2);
  SELECT * INTO pilot FROM public.editorial_pilot p WHERE p.id = _pilot_id FOR UPDATE;
  checked_at := clock_timestamp();
  IF NOT FOUND OR pilot.authorized_at > checked_at THEN
    RAISE EXCEPTION 'pilot_not_authorized';
  END IF;
  IF pilot.killed_at IS NOT NULL THEN
    RAISE EXCEPTION 'pilot_killed';
  END IF;
  IF pilot.expires_at <= checked_at THEN
    RAISE EXCEPTION 'pilot_expired';
  END IF;
  -- Source allowlist of this pilot: the page must sit under one of its host/path prefixes.
  IF NOT EXISTS (SELECT 1 FROM unnest(pilot.source_prefixes) AS allowed(prefix)
                  WHERE allowed.prefix ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+/'
                    AND starts_with(lower(key), allowed.prefix)) THEN
    RAISE EXCEPTION 'source_not_allowed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pipeline_runs r
                  WHERE r.id = _run_id AND r.status = 'running' AND r.job_name = 'fetch-and-process-feeds') THEN
    RAISE EXCEPTION 'invalid_pilot_run';
  END IF;
  IF EXISTS (SELECT 1 FROM public.editorial_pilot_attempts a WHERE a.source_key = key) THEN
    RAISE EXCEPTION 'candidate_already_processed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.articles a
              WHERE public.editorial_source_key(a.source_url) COLLATE "C" = key) THEN
    RAISE EXCEPTION 'candidate_already_processed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.editorial_pilot_attempts a WHERE a.run_id = _run_id) THEN
    RAISE EXCEPTION 'run_attempt_limit';
  END IF;
  -- No concurrent generation. A reservation that never completed keeps its slot and
  -- its reserved cost: the outcome is unknown, so it is never retried or refunded.
  IF EXISTS (SELECT 1 FROM public.editorial_pilot_attempts a
              WHERE a.status = 'reserved' AND a.reserved_at > checked_at - interval '20 minutes') THEN
    RAISE EXCEPTION 'generation_in_progress';
  END IF;
  -- Rolling limits count every pilot, so two pilots can never add up to more.
  IF (SELECT count(*) FROM public.editorial_pilot_attempts a
       WHERE a.reserved_at > checked_at - interval '24 hours') >= 2 THEN
    RAISE EXCEPTION 'daily_attempt_limit';
  END IF;
  IF (SELECT count(*) FROM public.editorial_pilot_attempts a WHERE a.pilot_id = _pilot_id) >= 14 THEN
    RAISE EXCEPTION 'pilot_attempt_limit';
  END IF;
  SELECT coalesce(sum(coalesce(a.actual_credits, a.reserved_credits)), 0) INTO spent
    FROM public.editorial_pilot_attempts a WHERE a.pilot_id = _pilot_id;
  IF spent + _estimated_credits > pilot.budget_credits THEN
    RAISE EXCEPTION 'pilot_budget_exhausted';
  END IF;

  INSERT INTO public.editorial_pilot_attempts (pilot_id, run_id, source_key, reserved_at, reserved_credits)
  VALUES (_pilot_id, _run_id, key, checked_at, _estimated_credits)
  RETURNING id INTO attempt;
  RETURN attempt;
END;
$function$;

CREATE OR REPLACE FUNCTION public.publish_editorial_pilot_article(_attempt_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  attempt public.editorial_pilot_attempts%ROWTYPE;
  pilot public.editorial_pilot%ROWTYPE;
  checked_at timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(74321, 2);
  SELECT * INTO attempt FROM public.editorial_pilot_attempts a WHERE a.id = _attempt_id FOR UPDATE;
  IF NOT FOUND OR attempt.status <> 'draft' OR attempt.gate_decision <> 'PUBLISH' OR attempt.article_id IS NULL THEN
    RAISE EXCEPTION 'attempt_not_publishable';
  END IF;
  SELECT * INTO pilot FROM public.editorial_pilot p WHERE p.id = attempt.pilot_id FOR UPDATE;
  checked_at := clock_timestamp();
  IF NOT FOUND OR pilot.killed_at IS NOT NULL OR pilot.expires_at <= checked_at THEN
    RAISE EXCEPTION 'pilot_not_active';
  END IF;
  -- The pilot's own cap, counted over every pilot's publications in the last 24 hours.
  IF (SELECT count(*) FROM public.editorial_pilot_attempts a
       WHERE a.published_at > checked_at - interval '24 hours') >= pilot.max_published_per_24h THEN
    RAISE EXCEPTION 'daily_publish_limit';
  END IF;
  UPDATE public.articles art SET published = true
   WHERE art.id = attempt.article_id AND art.published IS NOT TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'article_not_a_draft';
  END IF;
  UPDATE public.editorial_pilot_attempts a
     SET status = 'published', published_at = checked_at WHERE a.id = _attempt_id;
  RETURN true;
END;
$function$;
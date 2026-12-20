ALTER TABLE public.editorial_pilot
  ADD COLUMN allowed_feed_id uuid REFERENCES public.rss_feeds(id) ON DELETE RESTRICT;
COMMENT ON COLUMN public.editorial_pilot.allowed_feed_id IS
  'The one rss_feeds row this pilot may generate from. NULL (pilots authorised before 2026-12-20) allows nothing.';
CREATE INDEX editorial_pilot_allowed_feed_idx ON public.editorial_pilot (allowed_feed_id);

ALTER TABLE public.editorial_pilot_attempts
  ADD COLUMN feed_id uuid REFERENCES public.rss_feeds(id) ON DELETE RESTRICT;
COMMENT ON COLUMN public.editorial_pilot_attempts.feed_id IS
  'Feed the reservation was authorised for; written only by reserve_editorial_pilot_attempt.';
CREATE INDEX editorial_pilot_attempts_feed_idx ON public.editorial_pilot_attempts (feed_id);

CREATE OR REPLACE FUNCTION public.editorial_pilot_scope(_pilot_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'pilot_id', p.id,
    'allowed_feed_id', p.allowed_feed_id,
    'source_prefixes', to_jsonb(p.source_prefixes),
    'max_published_per_24h', p.max_published_per_24h,
    'content_profile', p.content_profile,
    'expires_at', p.expires_at,
    'active', p.killed_at IS NULL AND p.authorized_at <= clock_timestamp() AND p.expires_at > clock_timestamp())
    FROM public.editorial_pilot p WHERE p.id = _pilot_id;
$function$;

-- The host/path-only reservation is removed: there is no fallback without a feed identity.
DROP FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric);

CREATE FUNCTION public.reserve_editorial_pilot_attempt(_pilot_id uuid, _run_id uuid, _source_url text, _estimated_credits numeric, _feed_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  pilot public.editorial_pilot%ROWTYPE;
  checked_at timestamptz;
  key text;
  candidate text;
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
  -- Exact feed authorisation. A pilot without a feed, a request without one, another feed
  -- (also on the same host) or an inactive feed reserves nothing.
  IF pilot.allowed_feed_id IS NULL THEN
    RAISE EXCEPTION 'feed_authorization_missing';
  END IF;
  IF _feed_id IS NULL THEN
    RAISE EXCEPTION 'feed_identity_missing';
  END IF;
  IF _feed_id <> pilot.allowed_feed_id THEN
    RAISE EXCEPTION 'feed_not_allowed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rss_feeds f WHERE f.id = pilot.allowed_feed_id AND f.active IS TRUE) THEN
    RAISE EXCEPTION 'feed_not_active';
  END IF;
  -- Source allowlist of this pilot: the page must also sit under one of its host/path prefixes.
  IF NOT EXISTS (SELECT 1 FROM unnest(pilot.source_prefixes) AS allowed(prefix)
                  WHERE allowed.prefix ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+/'
                    AND starts_with(lower(key), allowed.prefix)) THEN
    RAISE EXCEPTION 'source_not_allowed';
  END IF;
  -- Provenance: the caller's feed id is not trusted. The stored candidate must have been
  -- observed in the authorised feed within 24 hours, and never in any other feed.
  candidate := encode(sha256(convert_to(key, 'UTF8')), 'hex');
  IF NOT EXISTS (SELECT 1 FROM public.editorial_candidate_observations o
                  WHERE o.candidate_id = candidate COLLATE "C" AND o.feed_id = pilot.allowed_feed_id
                    AND o.observed_at > checked_at - interval '24 hours') THEN
    RAISE EXCEPTION 'candidate_provenance_missing';
  END IF;
  IF EXISTS (SELECT 1 FROM public.editorial_candidate_observations o
              WHERE o.candidate_id = candidate COLLATE "C" AND o.feed_id <> pilot.allowed_feed_id) THEN
    RAISE EXCEPTION 'candidate_provenance_conflict';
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

  INSERT INTO public.editorial_pilot_attempts (pilot_id, run_id, source_key, reserved_at, reserved_credits, feed_id)
  VALUES (_pilot_id, _run_id, key, checked_at, _estimated_credits, pilot.allowed_feed_id)
  RETURNING id INTO attempt;
  RETURN attempt;
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric, uuid) TO service_role;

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
  -- Publication is bound to the authorised reservation: same feed as the pilot, and the
  -- draft must come from the very source page that was reserved.
  IF pilot.allowed_feed_id IS NULL OR attempt.feed_id IS DISTINCT FROM pilot.allowed_feed_id THEN
    RAISE EXCEPTION 'feed_not_allowed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.articles art
                  WHERE art.id = attempt.article_id
                    AND public.editorial_source_key(art.source_url) COLLATE "C" = attempt.source_key) THEN
    RAISE EXCEPTION 'article_source_mismatch';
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
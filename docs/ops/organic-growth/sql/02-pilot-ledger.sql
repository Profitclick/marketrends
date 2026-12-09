-- ORGANIC GROWTH LAUNCH V1: persistent ledger for the autonomous news pilot.
-- NOT APPLIED. Run only after explicit approval, through the migration tool,
-- which wraps the file in one transaction and journals it (no BEGIN/COMMIT here).
-- Requires 01-candidate-registry.sql (public.editorial_source_key).
-- Applying this file authorises nothing: with no row in editorial_pilot every
-- reservation fails with pilot_not_authorized.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

CREATE TABLE public.editorial_pilot (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  id uuid NOT NULL UNIQUE,
  authorized_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  killed_at timestamptz,
  budget_credits numeric NOT NULL CHECK (budget_credits > 0 AND budget_credits <= 2),
  CHECK (expires_at > authorized_at AND expires_at <= authorized_at + interval '7 days')
);

CREATE TABLE public.editorial_pilot_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pilot_id uuid NOT NULL REFERENCES public.editorial_pilot(id) ON DELETE RESTRICT,
  run_id uuid NOT NULL REFERENCES public.pipeline_runs(id) ON DELETE RESTRICT,
  -- One attempt per source article, ever: a processed candidate is never generated again.
  source_key text COLLATE "C" NOT NULL UNIQUE,
  reserved_at timestamptz NOT NULL,
  reserved_credits numeric NOT NULL CHECK (reserved_credits > 0),
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'failed', 'draft', 'review_required', 'published', 'withdrawn')),
  completed_at timestamptz,
  prompt_tokens integer CHECK (prompt_tokens >= 0),
  completion_tokens integer CHECK (completion_tokens >= 0),
  actual_credits numeric CHECK (actual_credits >= 0),
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  gate_decision text CHECK (gate_decision IN ('PUBLISH', 'REVIEW_REQUIRED', 'REJECT')),
  gate_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  published_at timestamptz,
  withdrawn_at timestamptz,
  -- One attempt per run.
  UNIQUE (run_id)
);
CREATE INDEX editorial_pilot_attempts_reserved_idx ON public.editorial_pilot_attempts (reserved_at);

ALTER TABLE public.editorial_pilot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_pilot_attempts ENABLE ROW LEVEL SECURITY;
-- No policies and no direct grants: the service role works only through the functions
-- below, so it cannot authorise a pilot, raise its budget or rewrite the ledger.
REVOKE ALL ON public.editorial_pilot, public.editorial_pilot_attempts
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.reserve_editorial_pilot_attempt(
  _pilot_id uuid, _run_id uuid, _source_url text, _estimated_credits numeric)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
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
$$;

-- Records the outcome of the single provider attempt. Only a reserved attempt can be
-- completed, once. Without measured usage the reserved (worst-case) cost stays charged.
CREATE FUNCTION public.complete_editorial_pilot_attempt(
  _attempt_id uuid, _status text, _prompt_tokens integer, _completion_tokens integer,
  _actual_credits numeric, _article_id uuid, _gate_decision text, _gate_reasons jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF _status NOT IN ('failed', 'draft', 'review_required') OR
     (_status <> 'failed' AND _article_id IS NULL) OR
     (_status = 'draft' AND _gate_decision IS DISTINCT FROM 'PUBLISH') THEN
    RAISE EXCEPTION 'invalid_attempt_outcome';
  END IF;
  PERFORM pg_advisory_xact_lock(74321, 2);
  UPDATE public.editorial_pilot_attempts a
     SET status = _status, completed_at = clock_timestamp(),
         prompt_tokens = _prompt_tokens, completion_tokens = _completion_tokens,
         actual_credits = CASE WHEN _actual_credits >= 0 THEN greatest(_actual_credits, 0) END,
         article_id = _article_id, gate_decision = _gate_decision,
         gate_reasons = coalesce(_gate_reasons, '[]'::jsonb)
   WHERE a.id = _attempt_id AND a.status = 'reserved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'attempt_not_reserved';
  END IF;
END;
$$;

-- The only path that publishes a pilot article. Limits: one per run (one attempt per
-- run), two per rolling 24 hours. The article must be the attempt's own unpublished draft.
CREATE FUNCTION public.publish_editorial_pilot_article(_attempt_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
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
  IF pilot.killed_at IS NOT NULL OR pilot.expires_at <= checked_at THEN
    RAISE EXCEPTION 'pilot_not_active';
  END IF;
  IF (SELECT count(*) FROM public.editorial_pilot_attempts a
       WHERE a.published_at > checked_at - interval '24 hours') >= 2 THEN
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
$$;

-- Conditional rollback of one publication: returns the article to draft only when it is
-- still the article this attempt published. Never deletes; the ledger keeps the history.
CREATE FUNCTION public.withdraw_editorial_pilot_article(_attempt_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  attempt public.editorial_pilot_attempts%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(74321, 2);
  SELECT * INTO attempt FROM public.editorial_pilot_attempts a WHERE a.id = _attempt_id FOR UPDATE;
  IF NOT FOUND OR attempt.status <> 'published' OR attempt.article_id IS NULL THEN
    RAISE EXCEPTION 'attempt_not_published';
  END IF;
  UPDATE public.articles art SET published = false
   WHERE art.id = attempt.article_id AND art.published IS TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'article_not_published';
  END IF;
  UPDATE public.editorial_pilot_attempts a
     SET status = 'withdrawn', withdrawn_at = clock_timestamp() WHERE a.id = _attempt_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_editorial_pilot_attempt(uuid, text, integer, integer, numeric, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_editorial_pilot_article(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.withdraw_editorial_pilot_article(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_editorial_pilot_attempt(uuid, text, integer, integer, numeric, uuid, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.publish_editorial_pilot_article(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdraw_editorial_pilot_article(uuid) TO service_role;

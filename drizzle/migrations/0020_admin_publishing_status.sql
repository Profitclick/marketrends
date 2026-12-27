-- Read-only status for the admin dashboard: the real schedule, the last time each
-- job fired, the active publishing window and the confirmed runs from the journal.
-- Never returns a job's command text (it can carry request details).
CREATE OR REPLACE FUNCTION public.admin_publishing_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;

  WITH jobs AS (
    SELECT j.jobid, j.jobname, j.schedule, j.active,
           CASE WHEN j.command LIKE '%pilot_run%' THEN 'publishing'
                WHEN j.command LIKE '%fetch_only%' THEN 'collection' END AS kind
    FROM cron.job j
    WHERE j.command LIKE '%fetch-and-process-feeds%'
  ),
  runs AS (
    SELECT r.id, r.status, r.started_at, r.completed_at, r.published, r.failed, r.error,
           CASE WHEN r.details->>'pilot_run' = 'true' THEN 'publishing'
                WHEN r.details->>'fetch_only' = 'true' THEN 'collection'
                ELSE 'other' END AS kind,
           r.details->'total_items_collected' AS items_collected,
           r.details->'ai_calls' AS ai_calls,
           r.details->'generation_attempts' AS generation_attempts,
           r.details->>'pilot_stop' AS pilot_stop
    FROM public.pipeline_runs r
    WHERE r.job_name = 'fetch-and-process-feeds'
      AND r.started_at > now() - interval '30 days'
  ),
  ranked AS (
    SELECT runs.*, row_number() OVER (PARTITION BY kind ORDER BY started_at DESC) AS rn FROM runs
  )
  SELECT jsonb_build_object(
    'generated_at', now(),
    'jobs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'kind', jobs.kind, 'name', jobs.jobname, 'schedule', jobs.schedule, 'active', jobs.active,
        'last_fired_at', (SELECT max(d.start_time) FROM cron.job_run_details d WHERE d.jobid = jobs.jobid)
      ) ORDER BY jobs.jobid)
      FROM jobs WHERE jobs.kind IS NOT NULL), '[]'::jsonb),
    'publishing_window', (
      SELECT jsonb_build_object('starts_at', p.authorized_at, 'expires_at', p.expires_at,
                                'max_published_per_24h', p.max_published_per_24h)
      FROM public.editorial_pilot p
      WHERE p.killed_at IS NULL AND p.authorized_at <= now() AND p.expires_at > now()
      ORDER BY p.authorized_at DESC LIMIT 1),
    'runs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ranked.id, 'kind', ranked.kind, 'status', ranked.status,
        'started_at', ranked.started_at, 'completed_at', ranked.completed_at,
        'published', ranked.published, 'failed', ranked.failed, 'error', ranked.error,
        'items_collected', ranked.items_collected, 'ai_calls', ranked.ai_calls,
        'generation_attempts', ranked.generation_attempts, 'pilot_stop', ranked.pilot_stop
      ) ORDER BY ranked.started_at DESC)
      FROM ranked WHERE ranked.rn <= 10 AND ranked.kind <> 'other'), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_publishing_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_publishing_status() TO authenticated, service_role;

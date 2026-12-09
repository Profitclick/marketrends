-- NOT APPLIED. Operator only. Switch generation off and let running requests finish first.
-- Export the ledger first if it must be kept. Published pilot articles are not touched:
-- withdraw them one by one with withdraw_editorial_pilot_article before this, if wanted.
-- Refuses to run while a generation is in flight. No CASCADE, no retries.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.editorial_pilot_attempts a
              WHERE a.status = 'reserved' AND a.reserved_at > clock_timestamp() - interval '20 minutes') THEN
    RAISE EXCEPTION 'generation_in_progress';
  END IF;
END $$;
DROP FUNCTION public.withdraw_editorial_pilot_article(uuid);
DROP FUNCTION public.publish_editorial_pilot_article(uuid);
DROP FUNCTION public.complete_editorial_pilot_attempt(uuid, text, integer, integer, numeric, uuid, text, jsonb);
DROP FUNCTION public.reserve_editorial_pilot_attempt(uuid, uuid, text, numeric);
DROP TABLE public.editorial_pilot_attempts;
DROP TABLE public.editorial_pilot;
-- Registry (01-candidate-registry.sql), in reverse order of creation.
DROP FUNCTION public.prune_editorial_candidate_registry();
DROP FUNCTION public.claim_editorial_candidates(text[]);
DROP FUNCTION public.record_editorial_candidate_batch(uuid, jsonb);
DROP TABLE public.editorial_candidate_observations;
DROP TABLE public.editorial_candidates;
DROP INDEX public.articles_editorial_source_key_idx;
DROP DOMAIN public.editorial_candidate_reason;
DROP FUNCTION public.editorial_source_key(text);
COMMIT;

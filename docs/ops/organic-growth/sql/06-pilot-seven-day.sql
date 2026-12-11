-- NOT APPLIED. Starts the seven-day news pilot: owner only, after separate approval.
-- The pilot table holds one row, and the Gate C attempt references it, so the row is reused:
-- the Gate C attempt counts as one of the 14 and its cost stays charged against the budget.
-- Changes nothing unless the Gate C pilot is closed; run it once and check that one row returns.
-- Limits enforced by reserve_editorial_pilot_attempt and publish_editorial_pilot_article:
-- 1 attempt per run, 2 attempts and 2 publications per rolling 24 hours, 14 attempts in total,
-- budget 0.55 credits, automatic stop at expires_at.
-- Kill switch at any time:  UPDATE public.editorial_pilot SET killed_at = now();
UPDATE public.editorial_pilot
   SET authorized_at = now(), expires_at = now() + interval '7 days',
       budget_credits = 0.55, killed_at = NULL
 WHERE killed_at IS NOT NULL
RETURNING id, authorized_at, expires_at, budget_credits;

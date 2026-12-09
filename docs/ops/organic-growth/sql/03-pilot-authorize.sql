-- NOT APPLIED. Starts the pilot: owner only, after separate approval. One row, seven
-- days at most, budget in credits (2 at most). Replace the placeholder id before running.
-- Kill switch at any time:  UPDATE public.editorial_pilot SET killed_at = now();
INSERT INTO public.editorial_pilot (id, expires_at, budget_credits)
VALUES (gen_random_uuid(), now() + interval '7 days', 2)
RETURNING id, authorized_at, expires_at, budget_credits;

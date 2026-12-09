SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DROP POLICY IF EXISTS "authors_public_read" ON public.authors;

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'authors' AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Authors row-level protection must remain enabled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'authors'
      AND policyname <> 'Admins manage authors'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'authors'
      AND policyname = 'Admins manage authors' AND cmd = 'ALL'
      AND roles = ARRAY['authenticated']::name[]
      AND qual = 'is_admin()' AND with_check = 'is_admin()'
  ) THEN
    RAISE EXCEPTION 'Authors must retain only the existing administrator policy';
  END IF;
END
$verify$;
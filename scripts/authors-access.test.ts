import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "drizzle/migrations/0015_restrict_authors_read_to_admins.sql",
  "utf8",
);

test("authors migration removes unrestricted public reading without replacing it", () => {
  expect(migration).toMatch(/DROP POLICY IF EXISTS "authors_public_read" ON public\.authors;/);
  expect(migration).not.toMatch(/CREATE POLICY|DISABLE ROW LEVEL SECURITY|GRANT/i);
  expect(migration).toContain("AND c.relrowsecurity");
  expect(migration).toContain("RAISE EXCEPTION 'Authors row-level protection must remain enabled'");
});

test("authors migration aborts unless only the authenticated administrator policy remains", () => {
  expect(migration).toContain("policyname <> 'Admins manage authors'");
  expect(migration).toContain("policyname = 'Admins manage authors' AND cmd = 'ALL'");
  expect(migration).toContain("roles = ARRAY['authenticated']::name[]");
  expect(migration).toContain("qual = 'is_admin()' AND with_check = 'is_admin()'");
  expect(migration).toContain("RAISE EXCEPTION 'Authors must retain only the existing administrator policy'");
});
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { nextRegisteredCandidate, registryObservations } from "../supabase/functions/fetch-and-process-feeds/candidate-evidence.ts";
import { type Candidate, sourceKey } from "../supabase/functions/fetch-and-process-feeds/discovery.ts";
import { attemptCostCeiling } from "../supabase/functions/fetch-and-process-feeds/pilot-controls.ts";

// ORGANIC GROWTH LAUNCH V1: applies the registry and pilot-ledger SQL to a throwaway local
// PostgreSQL and exercises every limit. Never touches the project database. Set
// ORGANIC_PG_BIN (or SEO09C_PG_BIN) to a PostgreSQL bin directory; without it the suite is
// skipped and the SQL checks are UNVERIFIED.
const PG_BIN = process.env["ORGANIC_PG_BIN"] ?? process.env["SEO09C_PG_BIN"];
const SQL_DIR = "docs/ops/organic-growth/sql";
const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
let dir = "";

const wrap = (bin: string, args: string[]): [string, string[]] => isRoot
  ? ["setpriv", ["--reuid=65534", "--regid=65534", "--clear-groups", path.join(PG_BIN ?? "", bin), ...args]]
  : [path.join(PG_BIN ?? "", bin), args];
function run(bin: string, args: string[]) {
  const [command, fullArgs] = wrap(bin, args);
  const result = spawnSync(command, fullArgs, { encoding: "utf8" });
  return { code: result.status ?? 1, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}
const psqlArgs = (args: string[]) => ["-h", dir, "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", ...args];
const sql = (text: string) => run("psql", psqlArgs(["-c", text]));
const ok = (text: string) => {
  const result = sql(text);
  if (result.code !== 0) throw new Error(result.out);
  return result.out.trim();
};
const fails = (text: string) => {
  const result = sql(text);
  expect(result.code).not.toBe(0);
  return result.out;
};
const sqlAsync = (text: string) => new Promise<{ code: number; out: string }>((resolve) => {
  const [command, fullArgs] = wrap("psql", psqlArgs(["-c", text]));
  const child = spawn(command, fullArgs);
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => resolve({ code: code ?? 1, out }));
});

const PILOT = "11111111-1111-4111-8111-111111111111";
const runId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const reserve = (n: number, url: string, credits: string = "0.1") =>
  `SELECT public.reserve_editorial_pilot_attempt('${PILOT}', '${runId(n)}', '${url}', ${credits})`;
const finish = (attempt: string, status: string, decision: string | null, article: string | null, credits = "0.02") =>
  `SELECT public.complete_editorial_pilot_attempt('${attempt}', '${status}', 3000, 700, ${credits}, ` +
  `${article ? `'${article}'` : "NULL"}, ${decision ? `'${decision}'` : "NULL"}, '[]'::jsonb)`;

function applyForward() {
  // One transaction, as the migration tool runs it.
  const body = `BEGIN;\n${fs.readFileSync(`${SQL_DIR}/02-pilot-ledger.sql`, "utf8").replace("-- Requires", "\\i " + path.join(dir, "01.sql") + "\n-- Requires")}\nCOMMIT;`;
  fs.writeFileSync(path.join(dir, "forward.sql"), body.replace(/^SET LOCAL lock_timeout[^\n]*\nSET LOCAL statement_timeout[^\n]*\n/m, (m) => m));
  return run("psql", psqlArgs(["-f", path.join(dir, "forward.sql")]));
}
function reset() {
  ok(`DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.pipeline_runs (id uuid PRIMARY KEY, job_name text NOT NULL, status text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), details jsonb NOT NULL DEFAULT '{}');
    CREATE TABLE public.rss_feeds (id uuid PRIMARY KEY, name text, active boolean);
    CREATE TABLE public.articles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_url text NOT NULL, published boolean DEFAULT false);
    INSERT INTO public.pipeline_runs (id, job_name, status) SELECT ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'fetch-and-process-feeds', 'running' FROM generate_series(1, 30) g;
    INSERT INTO public.articles (id, source_url, published) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'https://www.ssb.no/existing/', true);`);
  const applied = applyForward();
  if (applied.code !== 0) throw new Error(applied.out);
}
const authorize = (budget = "2", days = "7 days") =>
  ok(`INSERT INTO public.editorial_pilot (id, expires_at, budget_credits) VALUES ('${PILOT}', now() + interval '${days}', ${budget})`);
const draft = () => ok(`INSERT INTO public.articles (source_url) VALUES ('https://x.example/' || gen_random_uuid()) RETURNING id`);
// Moves earlier attempts out of the concurrency and 24-hour windows.
const age = (hours: number) => ok(`ALTER TABLE public.editorial_pilot_attempts DISABLE TRIGGER ALL;
  UPDATE public.editorial_pilot_attempts SET reserved_at = reserved_at - interval '${hours} hours', published_at = published_at - interval '${hours} hours'`);

// One throwaway server for the whole file.
beforeAll(() => {
  if (!PG_BIN) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "organic-pg-"));
  if (isRoot) fs.chownSync(dir, 65534, 65534);
  fs.chmodSync(dir, 0o700);
  const data = path.join(dir, "data");
  const init = run("initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C"]);
  if (init.code !== 0) throw new Error(init.out);
  const start = run("pg_ctl", ["-D", data, "-o", `-k ${dir} -c listen_addresses=''`, "-l", path.join(dir, "log"), "-w", "start"]);
  if (start.code !== 0) throw new Error(start.out);
  fs.copyFileSync(`${SQL_DIR}/01-candidate-registry.sql`, path.join(dir, "01.sql"));
  fs.copyFileSync(`${SQL_DIR}/rollback.sql`, path.join(dir, "rollback.sql"));
  if (isRoot) for (const f of ["01.sql", "rollback.sql"]) fs.chownSync(path.join(dir, f), 65534, 65534);
  ok("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
}, 120_000);
afterAll(() => {
  if (dir) {
    run("pg_ctl", ["-D", path.join(dir, "data"), "-m", "immediate", "stop"]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe.skipIf(!PG_BIN)("pilot ledger SQL (isolated PostgreSQL)", () => {
  test("S01 forward applies atomically, rollback removes everything, and it can be applied again", () => {
    reset();
    expect(ok("SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'editorial_%'")).toBe("4");
    const again = applyForward();
    expect(again.code).not.toBe(0); // strict CREATE: a second application fails and changes nothing
    expect(run("psql", psqlArgs(["-f", path.join(dir, "rollback.sql")])).code).toBe(0);
    expect(ok("SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'editorial_%'")).toBe("0");
    expect(ok("SELECT count(*) FROM pg_proc WHERE proname LIKE '%editorial%'")).toBe("0");
    expect(applyForward().code).toBe(0);
  });

  test("S02 applying the ledger authorises nothing; unknown cost blocks", () => {
    reset();
    expect(fails(reserve(1, "https://www.ssb.no/a"))).toContain("pilot_not_authorized");
    authorize();
    expect(fails(reserve(1, "https://www.ssb.no/a", "NULL"))).toContain("unknown_cost");
    expect(fails(reserve(1, "https://www.ssb.no/a", "0"))).toContain("unknown_cost");
    expect(ok("SELECT count(*) FROM public.editorial_pilot_attempts")).toBe("0");
  });

  test("S03 a processed candidate or existing article is never generated again", () => {
    reset(); authorize();
    const attempt = ok(reserve(1, "https://www.ssb.no/kpi/?utm_source=rss"));
    ok(finish(attempt, "failed", null, null));
    expect(fails(reserve(2, "https://ssb.no/kpi"))).toContain("candidate_already_processed");
    expect(fails(reserve(2, "https://ssb.no/existing?utm_medium=rss"))).toContain("candidate_already_processed");
    expect(fails(reserve(2, "not a url"))).toContain("invalid_source_url");
  });

  test("S04 one attempt per run, none while one is in flight, two per 24 hours, 14 per pilot", () => {
    reset(); authorize();
    const first = ok(reserve(1, "https://www.ssb.no/a"));
    expect(fails(reserve(1, "https://www.ssb.no/b"))).toContain("run_attempt_limit");
    expect(fails(reserve(2, "https://www.ssb.no/b"))).toContain("generation_in_progress");
    ok(finish(first, "failed", null, null));
    ok(finish(ok(reserve(2, "https://www.ssb.no/b")), "failed", null, null));
    expect(fails(reserve(3, "https://www.ssb.no/c"))).toContain("daily_attempt_limit");
    for (let n = 3; n <= 14; n++) { age(25); ok(finish(ok(reserve(n, `https://www.ssb.no/n${n}`, "0.01")), "failed", null, null)); }
    age(25);
    expect(fails(reserve(15, "https://www.ssb.no/n15", "0.01"))).toContain("pilot_attempt_limit");
    expect(ok("SELECT count(*) FROM public.editorial_pilot_attempts")).toBe("14");
  });

  test("S05 the budget stops before it is exceeded; unmeasured usage stays charged at worst case", () => {
    reset(); authorize("0.2");
    ok(finish(ok(reserve(1, "https://www.ssb.no/a", "0.12")), "failed", null, null, "NULL")); // no usage reported
    expect(fails(reserve(2, "https://www.ssb.no/b", "0.12"))).toContain("pilot_budget_exhausted");
    expect(ok(reserve(2, "https://www.ssb.no/b", "0.08"))).toMatch(/^[0-9a-f-]{36}$/);
    expect(fails("INSERT INTO public.editorial_pilot (id, expires_at, budget_credits) VALUES (gen_random_uuid(), now() + interval '1 day', 1)")).toContain("duplicate key");
    expect(fails("UPDATE public.editorial_pilot SET budget_credits = 5")).toContain("check constraint");
  });

  test("S06 an expired or killed pilot stops generation and publication; a pilot cannot exceed 7 days", () => {
    reset();
    expect(fails(`INSERT INTO public.editorial_pilot (id, expires_at, budget_credits) VALUES ('${PILOT}', now() + interval '8 days', 1)`)).toContain("check constraint");
    authorize();
    const attempt = ok(reserve(1, "https://www.ssb.no/a"));
    ok(finish(attempt, "draft", "PUBLISH", draft()));
    ok("UPDATE public.editorial_pilot SET killed_at = now()");
    expect(fails(reserve(2, "https://www.ssb.no/b"))).toContain("pilot_killed");
    expect(fails(`SELECT public.publish_editorial_pilot_article('${attempt}')`)).toContain("pilot_not_active");
    ok("UPDATE public.editorial_pilot SET killed_at = NULL, authorized_at = now() - interval '2 days', expires_at = now() - interval '1 second'");
    expect(fails(reserve(2, "https://www.ssb.no/b"))).toContain("pilot_expired");
  });

  test("S07 only a PUBLISH draft is published, at most two per 24 hours, and a publication can be withdrawn", () => {
    reset(); authorize();
    const review = ok(reserve(1, "https://www.ssb.no/a"));
    ok(finish(review, "review_required", "REVIEW_REQUIRED", draft()));
    expect(fails(`SELECT public.publish_editorial_pilot_article('${review}')`)).toContain("attempt_not_publishable");
    expect(fails(finish(ok(reserve(2, "https://www.ssb.no/b")), "draft", "REVIEW_REQUIRED", draft()))).toContain("invalid_attempt_outcome");
    ok("DELETE FROM public.editorial_pilot_attempts");
    const published: string[] = [];
    for (let n = 3; n <= 5; n++) {
      ok("ALTER TABLE public.editorial_pilot_attempts DISABLE TRIGGER ALL; UPDATE public.editorial_pilot_attempts SET reserved_at = reserved_at - interval '25 hours'");
      const attempt = ok(reserve(n, `https://www.ssb.no/p${n}`));
      const article = draft();
      ok(finish(attempt, "draft", "PUBLISH", article));
      if (n < 5) {
        expect(ok(`SELECT public.publish_editorial_pilot_article('${attempt}')`)).toBe("t");
        expect(ok(`SELECT published FROM public.articles WHERE id = '${article}'`)).toBe("t");
        expect(fails(`SELECT public.publish_editorial_pilot_article('${attempt}')`)).toContain("attempt_not_publishable"); // idempotent
        published.push(attempt);
      } else {
        expect(fails(`SELECT public.publish_editorial_pilot_article('${attempt}')`)).toContain("daily_publish_limit");
        expect(ok(`SELECT published FROM public.articles WHERE id = '${article}'`)).toBe("f");
      }
    }
    expect(ok(`SELECT public.withdraw_editorial_pilot_article('${published[0]}')`)).toBe("t");
    expect(ok(`SELECT a.published FROM public.articles a JOIN public.editorial_pilot_attempts t ON t.article_id = a.id WHERE t.id = '${published[0]}'`)).toBe("f");
    expect(fails(`SELECT public.withdraw_editorial_pilot_article('${published[0]}')`)).toContain("attempt_not_published");
    expect(ok("SELECT count(*) FROM public.articles WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND published")).toBe("1");
  });

  test("S08 two parallel runs: exactly one reservation succeeds", async () => {
    reset(); authorize();
    const results = await Promise.all([1, 2, 3, 4].map((n) => sqlAsync(reserve(n, `https://www.ssb.no/parallel-${n}`))));
    expect(results.filter((r) => r.code === 0).length).toBe(1);
    expect(results.filter((r) => r.out.includes("generation_in_progress")).length).toBe(3);
    expect(ok("SELECT count(*) FROM public.editorial_pilot_attempts")).toBe("1");
  });

  test("S09 only the service role may call the functions, and nobody but the owner can write the ledger", () => {
    reset(); authorize();
    for (const role of ["anon", "authenticated"]) {
      expect(fails(`SET ROLE ${role}; ${reserve(1, "https://www.ssb.no/a")}`)).toContain("permission denied");
    }
    expect(fails("SET ROLE service_role; UPDATE public.editorial_pilot SET budget_credits = 2")).toContain("permission denied");
    expect(fails("SET ROLE service_role; INSERT INTO public.editorial_pilot_attempts (pilot_id, run_id, source_key, reserved_at, reserved_credits) SELECT id, gen_random_uuid(), 'x', now(), 1 FROM public.editorial_pilot")).toContain("permission denied");
    expect(ok(`SET ROLE service_role; ${reserve(1, "https://www.ssb.no/a")}`)).toMatch(/^[0-9a-f-]{36}$/);
    expect(ok("SELECT count(*) FROM pg_proc WHERE proname LIKE '%editorial_pilot%' AND prosecdef AND proconfig::text LIKE '%search_path=%'")).toBe("4");
  });
});

// The scheduled pilot run of index.ts, step for step, against the real SQL: register this run's
// candidates, take the strongest registered one, reserve, claim, complete. No provider is called.
describe.skipIf(!PG_BIN)("scheduled seven-day pilot chain (isolated PostgreSQL)", () => {
  const FEED = "22222222-2222-4222-8222-222222222222";
  const CEILING = attemptCostCeiling(12000, Date.parse("2026-12-11T12:00:00Z")); // PROMPT_CHARS_CEILING in index.ts
  const page = (chars: number) => ({ text: "x".repeat(chars), reason: chars >= 800 ? null : "insufficient_evidence" });
  const lit = (value: unknown) => `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  let registryRuns = 100;
  let draftsWritten = 0;

  // One scheduled run. `stories` are this run's feed items, strongest first; returns what the run did.
  function scheduledRun(n: number, stories: { slug: string; score: number; chars: number }[]) {
    const entries = stories.map((s) => ({ feedId: FEED, item: { link: `https://www.ssb.no/nasjonalregnskap/${s.slug}`, title: `Sak ${s.slug} fra SSB`, pubDate: new Date(Date.now() - 3_600_000).toISOString().replace(/\.\d+Z$/, "Z") } }));
    const discovered = stories.map((s, i) => ({ qualified: true, route: "news", score: s.score, sourceKey: sourceKey(entries[i].item.link), source: { kind: "primary", autoPublish: true } })) as unknown as Candidate[];
    const chars = new Map(entries.map((e, i) => [e.item.link, stories[i].chars]));
    return registryObservations(entries, discovered, (link) => Promise.resolve(page(chars.get(link) ?? 0))).then((batch) => {
      const registryRun = runId(++registryRuns);
      ok(`INSERT INTO public.pipeline_runs (id, job_name, status) VALUES ('${registryRun}', 'editorial-candidate-registry', 'running')`);
      const recorded = JSON.parse(ok(`SELECT public.record_editorial_candidate_batch('${registryRun}', ${lit(batch.observations)}::jsonb)`));
      expect(recorded.run_id).toBe(registryRun);
      expect(recorded.ai_calls).toBe(0);
      const keys = entries.map((e) => ok(`SELECT public.editorial_source_key('${e.item.link}')`));
      const rows = keys.map((key) => {
        const row = ok(`SELECT row_to_json(c) FROM public.editorial_candidates c WHERE c.source_key = '${key}'`);
        return row ? JSON.parse(row) : null;
      });
      const next = nextRegisteredCandidate(entries, rows);
      if (!next) return { stop: "no_registered_candidate", link: null as string | null };
      const link = next.entry.item.link;
      const evidence = batch.pages.get(sourceKey(link) ?? "");
      if (!evidence || evidence.reason !== null) return { stop: "no_source_evidence", link };
      // Reserve before claim: a run stopped by a limit must not use up the candidate.
      const reserved = sql(`SELECT public.reserve_editorial_pilot_attempt('${PILOT}', '${runId(n)}', '${link}', ${CEILING})`);
      if (reserved.code !== 0) return { stop: /ERROR:\s+(\w+)/.exec(reserved.out)?.[1] ?? "attempt_not_reserved", link };
      const claimed = ok(`SELECT id FROM public.claim_editorial_candidates(ARRAY['${next.candidateId}'])`);
      expect(claimed).toBe(next.candidateId);
      draftsWritten++;
      ok(finish(reserved.out.trim(), "review_required", "REVIEW_REQUIRED", draft(), "0.005"));
      return { stop: null as string | null, link };
    });
  }
  const claimedCount = () => ok("SELECT count(*) FROM public.editorial_candidates WHERE claimed_at IS NOT NULL");

  test("S10 reuses the closed Gate C row, then registers, selects, reserves, claims and completes without a candidate id", async () => {
    reset();
    ok(`INSERT INTO public.rss_feeds (id, name, active) VALUES ('${FEED}', 'SSB', true)`);
    // Gate C as it ended: 0.05 credits, 24 hours, one attempt, closed.
    authorize("0.05", "1 day");
    ok(finish(ok(reserve(1, "https://www.ssb.no/gate-c", "0.038176")), "review_required", "REVIEW_REQUIRED", draft(), "0.010799"));
    const sevenDay = fs.readFileSync(`${SQL_DIR}/06-pilot-seven-day.sql`, "utf8");
    expect(ok(sevenDay)).toBe(""); // an open pilot is left alone
    ok("UPDATE public.editorial_pilot SET killed_at = now()");
    expect(ok(sevenDay)).toContain(PILOT);
    expect(ok(sevenDay)).toBe(""); // running it twice changes nothing
    expect(ok("SELECT budget_credits || '|' || (expires_at - authorized_at) || '|' || (killed_at IS NULL) FROM public.editorial_pilot")).toBe("0.55|7 days|true");
    age(30);

    expect(CEILING).toBe(0.038176);
    const stories = [{ slug: "a", score: 0.9, chars: 1500 }, { slug: "short", score: 0.85, chars: 300 }, { slug: "b", score: 0.8, chars: 1200 }, { slug: "c", score: 0.75, chars: 1200 }];
    expect(await scheduledRun(2, stories)).toEqual({ stop: null, link: "https://www.ssb.no/nasjonalregnskap/a" });
    // Next run: the claimed story and the one without enough source text are passed over.
    expect(await scheduledRun(3, stories)).toEqual({ stop: null, link: "https://www.ssb.no/nasjonalregnskap/b" });
    expect(ok("SELECT reason_code FROM public.editorial_candidates WHERE source_key LIKE '%short%'")).toBe("insufficient_evidence");
    // Third run inside 24 hours: stopped by the ledger before the claim, so the candidate stays available.
    expect(await scheduledRun(4, stories)).toEqual({ stop: "daily_attempt_limit", link: "https://www.ssb.no/nasjonalregnskap/c" });
    expect(claimedCount()).toBe("2");
    age(25);
    expect(await scheduledRun(5, stories)).toEqual({ stop: null, link: "https://www.ssb.no/nasjonalregnskap/c" });
    // Nothing left to generate: the run ends without a reservation.
    expect(await scheduledRun(6, stories)).toEqual({ stop: "no_registered_candidate", link: null });
    expect(ok("SELECT count(*) FROM public.editorial_pilot_attempts")).toBe("4");
  });

  test("S11 the pilot stops by itself at 14 attempts, on the budget and at expiry, and leaves candidates unclaimed", async () => {
    // Continues from S10: 4 attempts so far, including Gate C.
    for (let n = 7; n <= 16; n++) {
      age(25);
      expect((await scheduledRun(n, [{ slug: `d${n}`, score: 0.8, chars: 1000 }])).stop).toBeNull();
    }
    age(25);
    expect(ok("SELECT count(*) FROM public.editorial_pilot_attempts")).toBe("14");
    expect((await scheduledRun(17, [{ slug: "over", score: 0.8, chars: 1000 }])).stop).toBe("pilot_attempt_limit");
    expect(Number(ok("SELECT sum(coalesce(actual_credits, reserved_credits)) FROM public.editorial_pilot_attempts"))).toBeLessThanOrEqual(0.55);
    // Worst case, no usage ever reported: 13 reservations plus Gate C still fit the budget.
    expect(13 * (CEILING ?? 1) + 0.010799).toBeLessThanOrEqual(0.55);
    ok("UPDATE public.editorial_pilot SET authorized_at = now() - interval '7 days 1 hour', expires_at = now() - interval '1 hour'");
    expect((await scheduledRun(18, [{ slug: "late", score: 0.8, chars: 1000 }])).stop).toBe("pilot_expired");
    expect(ok("SELECT count(*) FROM public.editorial_candidates WHERE claimed_at IS NULL AND reason_code = 'qualified'")).toBe("2");
    expect(ok("SELECT count(*) FROM public.articles WHERE published")).toBe("1"); // only the pre-existing article
    expect(draftsWritten).toBe(13);
  });
});

test("static: ledger and rollback carry the agreed timeouts and no destructive shortcuts", () => {
  const forward = fs.readFileSync(`${SQL_DIR}/02-pilot-ledger.sql`, "utf8");
  const rollback = fs.readFileSync(`${SQL_DIR}/rollback.sql`, "utf8");
  for (const file of [forward, rollback]) {
    expect(file).toContain("SET LOCAL lock_timeout = '3s';");
    expect(file).toContain("SET LOCAL statement_timeout = '15s';");
    expect(file.replace(/^\s*--.*$/gm, "")).not.toMatch(/CASCADE|IF NOT EXISTS \w|IF EXISTS \w|OR REPLACE|TRUNCATE/);
  }
  expect(forward).not.toMatch(/^\s*(BEGIN|COMMIT);/m); // the migration tool owns the transaction
  expect(forward).not.toContain("INSERT INTO public.editorial_pilot (");
});

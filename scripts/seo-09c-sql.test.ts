import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// SEO-09C GATE B: runs the forward and rollback SQL against a throwaway local PostgreSQL.
// Never touches the project database. Set SEO09C_PG_BIN to a PostgreSQL bin directory
// (initdb, pg_ctl, psql) to run; without it the suite is skipped and T13–T17 are UNVERIFIED.
// Fixtures are technical test data only.

const PG_BIN = process.env["SEO09C_PG_BIN"];
const SQL_DIR = "docs/ops/seo-09c/sql";
const SLUGS = ["chatgpt-vs-claude", "nvidia-vs-amd", "openai-vs-anthropic"] as const;
// Canonical serialisation. Both SQL files must contain exactly these expressions (see the static test).
const CONTENT_HASH_SQL =
  "encode(sha256(convert_to(jsonb_build_object( 'title', c.title, 'content', c.content, 'summary', c.summary, " +
  "'meta_title', c.meta_title, 'meta_description', c.meta_description, 'faq_json', c.faq_json, " +
  "'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json, 'entity_a', c.entity_a, " +
  "'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex')";
const ROW_TOKEN_SQL = "encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex')";
const HASH_EXPR = CONTENT_HASH_SQL;
const normalize = (sql: string) => sql.replace(/\s+/g, " ");
const countOf = (text: string, part: string) => text.split(part).length - 1;

type Proposal = {
  id: string; slug: string; title: string; summary: string; content: string;
  meta_title: string; meta_description: string; entity_a: string; entity_b: string;
  faq_json: unknown; pros_cons_json: unknown; schema_json: unknown;
};
const proposals = SLUGS.map(
  (slug) => JSON.parse(fs.readFileSync(`docs/ops/seo-09c/editorial/${slug}.json`, "utf8")) as Proposal,
);

const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
let dir = "";

function run(bin: string, args: string[]) {
  const command = isRoot ? "setpriv" : path.join(PG_BIN ?? "", bin);
  const fullArgs = isRoot
    ? ["--reuid=65534", "--regid=65534", "--clear-groups", path.join(PG_BIN ?? "", bin), ...args]
    : args;
  const result = spawnSync(command, fullArgs, { encoding: "utf8" });
  return { code: result.status ?? 1, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}
const psql = (args: string[]) =>
  run("psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", ...args]);
const query = (sql: string) => {
  const result = psql(["-c", sql]);
  if (result.code !== 0) throw new Error(result.out);
  return result.out.trim();
};
const runFile = (name: string) => psql(["-f", path.join(dir, name)]);
const q = (value: string) => `$fx$${value}$fx$`;

function resetFixture() {
  const rows = proposals
    .map(
      (p) =>
        `(${q(p.id)}, ${q(p.slug)}, ${q(p.title)}, ${q(p.entity_a)}, ${q(p.entity_b)}, ${q(p.content)}, ${q(p.summary)}, ` +
        `${q(JSON.stringify(p.pros_cons_json))}::jsonb, ${q(JSON.stringify(p.faq_json))}::jsonb, ${q(JSON.stringify(p.schema_json))}::jsonb, ` +
        `${q(p.meta_title)}, ${q(p.meta_description)}, true, '2026-01-01T00:00:00Z')`,
    )
    .join(",\n");
  const sql = `
    DROP TABLE IF EXISTS public.comparison_pages, public.cluster_seed_nodes, public.entities CASCADE;
    CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS
      $fn$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $fn$;
    CREATE TABLE public.entities (id uuid PRIMARY KEY, name text NOT NULL, type text NOT NULL, aliases text[] NOT NULL DEFAULT '{}');
    CREATE TABLE public.cluster_seed_nodes (cluster_slug text, node_type text, node_id uuid, node_name text, strength text);
    CREATE TABLE public.comparison_pages (
      id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL, entity_a text NOT NULL, entity_b text NOT NULL,
      entity_a_id uuid REFERENCES public.entities(id) ON DELETE SET NULL,
      entity_b_id uuid REFERENCES public.entities(id) ON DELETE SET NULL,
      content text, summary text, pros_cons_json jsonb, faq_json jsonb, schema_json jsonb,
      meta_title text, meta_description text, published boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT '2026-01-01T00:00:00Z',
      updated_at timestamptz NOT NULL DEFAULT now(), embedded_at timestamptz, embedding text);
    CREATE TRIGGER trg_comparison_updated BEFORE UPDATE ON public.comparison_pages
      FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
    INSERT INTO public.entities (id, name, type, aliases) VALUES
      ('863a6a5c-79f7-4a2e-bb91-7b16ab21c381','ChatGPT','product','{ChatGPT}'),
      ('694cb358-bae7-44e8-876a-dc10a1d3de95','Claude','product','{Claude}'),
      ('bbda4af7-ff76-4b70-8d1f-1d507fc3a136','Nvidia','company','{Nvidia}'),
      ('0610fb12-3dac-4830-aa5d-ed83b33b09ae','OpenAI','company','{OpenAI}'),
      ('c379eb03-b1d5-40d1-86a7-ab3635b15088','Anthropic','company','{Anthropic}');
    INSERT INTO public.cluster_seed_nodes VALUES
      ('ai','entity','863a6a5c-79f7-4a2e-bb91-7b16ab21c381','ChatGPT','strong'),
      ('ai','entity','bbda4af7-ff76-4b70-8d1f-1d507fc3a136','Nvidia','strong'),
      ('ai','entity','0610fb12-3dac-4830-aa5d-ed83b33b09ae','OpenAI','strong'),
      ('ai','entity','c379eb03-b1d5-40d1-86a7-ab3635b15088','Anthropic','strong');
    INSERT INTO public.comparison_pages
      (id, slug, title, entity_a, entity_b, content, summary, pros_cons_json, faq_json, schema_json, meta_title, meta_description, published, updated_at)
    VALUES ${rows};
    INSERT INTO public.comparison_pages (id, slug, title, entity_a, entity_b, content, published, updated_at)
    SELECT ('00000000-0000-4000-8000-00000000000' || g)::uuid, 'fixture-' || g, 'Fixture ' || g, 'A', 'B', 'fixture', true, '2026-01-01T00:00:00Z'
      FROM generate_series(1, 5) g;`;
  fs.writeFileSync(path.join(dir, "fixture.sql"), sql);
  const result = runFile("fixture.sql");
  if (result.code !== 0) throw new Error(result.out);
}

const state = () =>
  query(
    "SELECT string_agg(slug || ':' || coalesce(entity_a_id::text,'NULL') || ':' || coalesce(entity_b_id::text,'NULL') || ':' || (updated_at > '2026-01-01T00:00:00Z'), ' ' ORDER BY slug) FROM public.comparison_pages",
  );
const INITIAL =
  "chatgpt-vs-claude:NULL:NULL:false fixture-1:NULL:NULL:false fixture-2:NULL:NULL:false fixture-3:NULL:NULL:false fixture-4:NULL:NULL:false fixture-5:NULL:NULL:false nvidia-vs-amd:NULL:NULL:false openai-vs-anthropic:NULL:NULL:false";
const FINAL =
  "chatgpt-vs-claude:863a6a5c-79f7-4a2e-bb91-7b16ab21c381:694cb358-bae7-44e8-876a-dc10a1d3de95:true fixture-1:NULL:NULL:false fixture-2:NULL:NULL:false fixture-3:NULL:NULL:false fixture-4:NULL:NULL:false fixture-5:NULL:NULL:false nvidia-vs-amd:bbda4af7-ff76-4b70-8d1f-1d507fc3a136:NULL:true openai-vs-anthropic:0610fb12-3dac-4830-aa5d-ed83b33b09ae:c379eb03-b1d5-40d1-86a7-ab3635b15088:true";
const contentHashes = () =>
  query(`SELECT string_agg(slug || '=' || ${HASH_EXPR}, ' ' ORDER BY slug) FROM public.comparison_pages c WHERE slug NOT LIKE 'fixture-%'`);

// Takes the post-operative row tokens printed by the forward run and writes a rollback file that carries them.
function rollbackWithTokens(forwardOutput: string, name = "gate-b-rollback-filled.sql") {
  let sql = fs.readFileSync(path.join(SQL_DIR, "gate-b-rollback.sql"), "utf8");
  for (const slug of SLUGS) {
    const match = new RegExp(`SEO09C_POSTOP ${slug} ([0-9a-f]{64}) `).exec(forwardOutput);
    if (!match?.[1]) throw new Error(`forward output has no post-operative token for ${slug}`);
    sql = sql.replace(`POSTOP_TOKEN_REQUIRED_${slug}`, match[1]);
  }
  fs.writeFileSync(path.join(dir, name), sql);
  return runFile(name);
}

// SEO-09C.2 GATE A helpers: the fixture starts from the committed production baseline.
type Baseline = Omit<Proposal, "published">;
const productionBaseline = JSON.parse(
  fs.readFileSync("docs/ops/seo-09c/editorial/production-baseline.json", "utf8"),
) as Baseline[];
function resetToProductionBaseline() {
  resetFixture();
  query("ALTER TABLE public.comparison_pages DISABLE TRIGGER trg_comparison_updated");
  for (const b of productionBaseline) {
    query(
      `UPDATE public.comparison_pages SET title = ${q(b.title)}, content = ${q(b.content)}, summary = ${q(b.summary)}, ` +
        `meta_title = ${q(b.meta_title)}, meta_description = ${q(b.meta_description)}, ` +
        `faq_json = ${q(JSON.stringify(b.faq_json))}::jsonb, pros_cons_json = ${q(JSON.stringify(b.pros_cons_json))}::jsonb, ` +
        `schema_json = ${q(JSON.stringify(b.schema_json))}::jsonb WHERE id = ${q(b.id)}`,
    );
  }
  query("ALTER TABLE public.comparison_pages ENABLE TRIGGER trg_comparison_updated");
}
function gateARollbackWithTokens(forwardOutput: string) {
  const name = "gate-a-rollback.filled.sql";
  let sql = fs.readFileSync(path.join(SQL_DIR, "gate-a-rollback.sql"), "utf8");
  for (const slug of SLUGS) {
    const match = new RegExp(`SEO09C_A_POSTOP ${slug} ([0-9a-f]{64}) `).exec(forwardOutput);
    if (!match?.[1]) throw new Error(`GATE A forward output has no post-operative token for ${slug}`);
    sql = sql.replace(`POSTOP_TOKEN_REQUIRED_${slug}`, match[1]);
  }
  fs.writeFileSync(path.join(dir, name), sql);
  return runFile(name);
}

// Static checks: run everywhere, no database needed.
describe("SEO-09C.2 GATE A SQL artefacts (static)", () => {
  const forward = fs.readFileSync(path.join(SQL_DIR, "gate-a-forward.sql"), "utf8");
  const rollback = fs.readFileSync(path.join(SQL_DIR, "gate-a-rollback.sql"), "utf8");
  const gateB = fs.readFileSync(path.join(SQL_DIR, "gate-b-forward.sql"), "utf8");
  // The embedded editorial values are data, not statements.
  const code = (sql: string) => sql.replace(/\$seo09c_data\$[\s\S]*?\$seo09c_data\$/g, "'DATA'");
  const hashes = (sql: string, key: string) =>
    [...sql.matchAll(new RegExp(`"slug":"([a-z-]+)".*?"${key}":"([0-9a-f]{64})"`, "g"))].map((m) => `${m[1]}=${m[2]}`);

  test("GATE A uses the GATE B serialisation and hands over exactly the GATE B baseline", () => {
    for (const sql of [forward, rollback]) {
      const flat = normalize(code(sql));
      expect(countOf(flat, CONTENT_HASH_SQL)).toBeGreaterThanOrEqual(4);
      expect(countOf(flat, ROW_TOKEN_SQL)).toBeGreaterThanOrEqual(4);
      expect(countOf(flat, "sha256(")).toBe(countOf(flat, CONTENT_HASH_SQL) + countOf(flat, ROW_TOKEN_SQL) + 2);
    }
    expect(hashes(forward, "h")).toHaveLength(3);
    expect(hashes(forward, "h")).toEqual(hashes(gateB, "h"));
    expect(hashes(rollback, "h")).toEqual(hashes(forward, "h"));
    expect(hashes(rollback, "pre")).toEqual(hashes(forward, "pre"));
    expect(hashes(forward, "pre")).toHaveLength(3);
  });

  test("GATE A is one atomic statement with timeouts, no trigger bypass and no embedding write", () => {
    for (const sql of [forward, rollback]) {
      const body = code(sql);
      expect(body).toMatch(/^BEGIN;$/m);
      expect(body.trimEnd().endsWith("COMMIT;")).toBe(true);
      expect(body).toContain("SET LOCAL lock_timeout = '3s';");
      expect(body).toContain("SET LOCAL statement_timeout = '15s';");
      expect(body).toContain("PERFORM set_config('lock_timeout', '3s', true);");
      expect(body).toContain("PERFORM set_config('statement_timeout', '15s', true);");
      expect(body).not.toMatch(/DISABLE\s+TRIGGER|session_replication_role|ALTER\s+TABLE/i);
      expect(countOf(body, "UPDATE public.comparison_pages")).toBe(1);
      expect(countOf(body, "DO $seo09c$")).toBe(1);
      expect(body).not.toMatch(/\b(INSERT|DELETE|TRUNCATE|DROP|CREATE)\b/);
      const set = /SET title[\s\S]*?FROM jsonb_to_recordset/.exec(body)?.[0] ?? "";
      expect(set).not.toMatch(/embedd|entity_|published|slug|created_at|updated_at/);
    }
    expect(forward).toContain("SEO09C_A_POSTOP");
    for (const slug of SLUGS) expect(rollback).toContain(`"post":"POSTOP_TOKEN_REQUIRED_${slug}"`);
  });
});

describe("SEO-09C GATE B SQL artefacts (static)", () => {
  const forward = fs.readFileSync(path.join(SQL_DIR, "gate-b-forward.sql"), "utf8");
  const rollback = fs.readFileSync(path.join(SQL_DIR, "gate-b-rollback.sql"), "utf8");

  test("both files use the identical unambiguous serialisation", () => {
    for (const sql of [forward, rollback]) {
      const flat = normalize(sql);
      expect(countOf(flat, CONTENT_HASH_SQL)).toBeGreaterThanOrEqual(2);
      expect(countOf(flat, ROW_TOKEN_SQL)).toBeGreaterThanOrEqual(3);
      // Every sha256 in the file is one of the two canonical expressions (plus the aggregate over row tokens).
      expect(countOf(flat, "sha256(")).toBe(countOf(flat, CONTENT_HASH_SQL) + countOf(flat, ROW_TOKEN_SQL) + 2);
      expect(flat).not.toContain("concat_ws");
      expect(flat).not.toContain("md5(");
    }
    const baseline = (sql: string) => [...sql.matchAll(/"slug":"([a-z-]+)".*?"h":"([0-9a-f]{64})"/g)].map((m) => `${m[1]}=${m[2]}`);
    expect(baseline(forward)).toHaveLength(3);
    expect(baseline(rollback)).toEqual(baseline(forward));
  });

  test("transaction, timeouts and trigger are not bypassed", () => {
    for (const sql of [forward, rollback]) {
      expect(sql).toMatch(/^BEGIN;$/m);
      expect(sql.trimEnd().endsWith("COMMIT;")).toBe(true);
      expect(sql).toContain("SET LOCAL lock_timeout = '3s';");
      expect(sql).toContain("SET LOCAL statement_timeout = '15s';");
      expect(sql).toContain("SET LOCAL TimeZone = 'UTC';");
      expect(sql).not.toMatch(/DISABLE\s+TRIGGER|session_replication_role|ALTER\s+TABLE/i);
      expect(countOf(sql, "UPDATE public.comparison_pages")).toBe(1);
      expect(sql).not.toMatch(/\b(INSERT|DELETE|TRUNCATE|DROP|CREATE)\b/);
    }
    expect(forward).toContain("SEO09C_POSTOP");
    for (const slug of SLUGS) expect(rollback).toContain(`"post":"POSTOP_TOKEN_REQUIRED_${slug}"`);
  });
});

describe.skipIf(!PG_BIN)("SEO-09C GATE B SQL in isolated PostgreSQL", () => {
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo09c-pg-"));
    for (const name of ["gate-b-forward.sql", "gate-b-rollback.sql", "gate-a-forward.sql", "gate-a-rollback.sql"]) {
      fs.copyFileSync(path.join(SQL_DIR, name), path.join(dir, name));
    }
    fs.chmodSync(dir, 0o755);
    if (isRoot) spawnSync("chown", ["-R", "65534:65534", dir]);
    const init = run("initdb", ["-D", path.join(dir, "data"), "-A", "trust", "-U", "postgres"]);
    if (init.code !== 0) throw new Error(init.out);
    const start = run("pg_ctl", [
      "-D", path.join(dir, "data"), "-w", "-l", path.join(dir, "pg.log"),
      "-o", `-c listen_addresses='' -k ${dir}`, "start",
    ]);
    if (start.code !== 0) throw new Error(start.out);
  });

  afterAll(() => {
    if (!dir) return;
    run("pg_ctl", ["-D", path.join(dir, "data"), "-m", "immediate", "stop"]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("embedded baseline hashes match the editorial proposals", () => {
    resetFixture();
    const forward = fs.readFileSync(path.join(SQL_DIR, "gate-b-forward.sql"), "utf8");
    const rollback = fs.readFileSync(path.join(SQL_DIR, "gate-b-rollback.sql"), "utf8");
    // After an approved editorial change, regenerate with SEO09C_PRINT_HASHES=1 and update both SQL files.
    if (process.env["SEO09C_PRINT_HASHES"]) console.log(`SEO09C_HASHES ${contentHashes()}`);
    for (const pair of contentHashes().split(" ")) {
      const [slug, hash] = pair.split("=");
      expect(forward).toContain(`"slug":"${slug}"`);
      expect(forward, `forward hash for ${slug} should be ${hash}`).toContain(`"h":"${hash}"`);
      expect(rollback, `rollback hash for ${slug} should be ${hash}`).toContain(`"h":"${hash}"`);
    }
  });

  test("T13 forward run changes three rows and fills five references", () => {
    resetFixture();
    expect(state()).toBe(INITIAL);
    const before = contentHashes();
    const result = runFile("gate-b-forward.sql");
    expect(result.out).toContain("3 rows changed");
    expect(result.code).toBe(0);
    expect(state()).toBe(FINAL);
    expect(contentHashes()).toBe(before);
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("5");
    expect(query("SELECT count(*) FROM public.entities")).toBe("5");
  });

  test("T14 repeated forward run changes nothing", () => {
    const stamps = () => query("SELECT string_agg(updated_at::text, ',' ORDER BY slug) FROM public.comparison_pages");
    const before = stamps();
    const result = runFile("gate-b-forward.sql");
    expect(result.code).toBe(0);
    expect(result.out).toContain("nothing to change");
    expect(stamps()).toBe(before);
    expect(state()).toBe(FINAL);
  });

  test("T15 a broken precondition aborts with a full rollback", () => {
    resetFixture();
    query("ALTER TABLE public.comparison_pages DISABLE TRIGGER trg_comparison_updated");
    query("UPDATE public.comparison_pages SET content = content || ' endret' WHERE slug = 'nvidia-vs-amd'");
    query("ALTER TABLE public.comparison_pages ENABLE TRIGGER trg_comparison_updated");
    const changedContent = runFile("gate-b-forward.sql");
    expect(changedContent.code).not.toBe(0);
    expect(changedContent.out).toContain("P4/P5 failed");
    expect(state()).toBe(INITIAL);

    resetFixture();
    query("ALTER TABLE public.comparison_pages DISABLE TRIGGER trg_comparison_updated");
    query("UPDATE public.comparison_pages SET entity_a_id = 'bbda4af7-ff76-4b70-8d1f-1d507fc3a136' WHERE slug = 'nvidia-vs-amd'");
    query("ALTER TABLE public.comparison_pages ENABLE TRIGGER trg_comparison_updated");
    const mixed = runFile("gate-b-forward.sql");
    expect(mixed.code).not.toBe(0);
    expect(mixed.out).toContain("mixed state");
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("1");

    resetFixture();
    query("INSERT INTO public.entities (id, name, type) VALUES ('22222222-2222-4222-8222-222222222222', 'AMD', 'company')");
    const amd = runFile("gate-b-forward.sql");
    expect(amd.code).not.toBe(0);
    expect(amd.out).toContain("P8 failed");
    expect(state()).toBe(INITIAL);
  });

  test("T16 conditional rollback restores the five NULL references", () => {
    resetFixture();
    const forwardRun = runFile("gate-b-forward.sql");
    expect(forwardRun.code).toBe(0);
    const before = contentHashes();
    const result = rollbackWithTokens(forwardRun.out);
    expect(result.out).toContain("3 rows changed");
    expect(result.code).toBe(0);
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("0");
    expect(contentHashes()).toBe(before);
    expect(query("SELECT count(*) FROM public.comparison_pages WHERE published")).toBe("8");
    const again = rollbackWithTokens(forwardRun.out);
    expect(again.code).toBe(0);
    expect(again.out).toContain("nothing to change");
  });

  test("T17 rollback aborts when a row was changed after the repair", () => {
    resetFixture();
    expect(runFile("gate-b-forward.sql").code).toBe(0);
    query("UPDATE public.comparison_pages SET summary = summary || ' senere endring' WHERE slug = 'chatgpt-vs-claude'");
    const result = runFile("gate-b-rollback.sql");
    expect(result.code).not.toBe(0);
    expect(result.out).toContain("P4/P5 failed");
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("5");
  });

  test("T18 forward reports the exact post-operative baseline, and rollback refuses to run without it", () => {
    resetFixture();
    const forwardRun = runFile("gate-b-forward.sql");
    expect(forwardRun.code).toBe(0);
    for (const slug of SLUGS) {
      const row = query(`SELECT ${ROW_TOKEN_SQL} || ' ' || to_char(c.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') FROM public.comparison_pages c WHERE slug = '${slug}'`);
      // Printed twice: as NOTICE and as a result set.
      expect(countOf(forwardRun.out, `SEO09C_POSTOP ${slug} ${row}`)).toBe(2);
    }
    const repeat = runFile("gate-b-forward.sql");
    for (const slug of SLUGS) {
      const line = new RegExp(`SEO09C_POSTOP ${slug} [0-9a-f]{64} \\S+`).exec(forwardRun.out)?.[0] ?? "missing";
      expect(repeat.out).toContain(line);
    }
    const withoutTokens = runFile("gate-b-rollback.sql");
    expect(withoutTokens.code).not.toBe(0);
    expect(withoutTokens.out).toContain("post-operative baseline missing");
    expect(state()).toBe(FINAL);
  });

  test("T19 rollback aborts when a later change only moved updated_at", () => {
    resetFixture();
    const forwardRun = runFile("gate-b-forward.sql");
    expect(forwardRun.code).toBe(0);
    const before = contentHashes();
    // No column value changes; the existing trigger alone moves updated_at.
    query("UPDATE public.comparison_pages SET published = published WHERE slug = 'openai-vs-anthropic'");
    expect(contentHashes()).toBe(before);
    const result = rollbackWithTokens(forwardRun.out);
    expect(result.code).not.toBe(0);
    expect(result.out).toContain("2 of 3 rows match the verified post-operative baseline");
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("5");
  });

  test("T20 rollback aborts when a field outside the content hash changed", () => {
    resetFixture();
    const forwardRun = runFile("gate-b-forward.sql");
    expect(forwardRun.code).toBe(0);
    const before = contentHashes();
    // Fixture-only: the trigger is switched off here so that updated_at stays identical and
    // only embedded_at differs. The SQL artefacts themselves never touch the trigger.
    query("ALTER TABLE public.comparison_pages DISABLE TRIGGER trg_comparison_updated");
    query("UPDATE public.comparison_pages SET embedded_at = '2026-02-02T00:00:00Z' WHERE slug = 'nvidia-vs-amd'");
    query("ALTER TABLE public.comparison_pages ENABLE TRIGGER trg_comparison_updated");
    expect(contentHashes()).toBe(before);
    const result = rollbackWithTokens(forwardRun.out);
    expect(result.code).not.toBe(0);
    expect(result.out).toContain("2 of 3 rows match the verified post-operative baseline");
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) FROM public.comparison_pages")).toBe("5");
  });

  test("T21 serialisation keeps NULL and field boundaries apart", () => {
    resetFixture();
    const hashOf = (slug: string) => query(`SELECT ${CONTENT_HASH_SQL} FROM public.comparison_pages c WHERE slug = '${slug}'`);
    query("UPDATE public.comparison_pages SET summary = 'x', meta_title = NULL WHERE slug = 'fixture-1'");
    query("UPDATE public.comparison_pages SET summary = NULL, meta_title = 'x' WHERE slug = 'fixture-2'");
    query("UPDATE public.comparison_pages SET summary = '', meta_title = 'x' WHERE slug = 'fixture-3'");
    query("UPDATE public.comparison_pages SET title = 'Fixture 1', content = 'fixture' WHERE slug LIKE 'fixture-%'");
    const hashes = [hashOf("fixture-1"), hashOf("fixture-2"), hashOf("fixture-3")];
    expect(new Set(hashes).size).toBe(3);
  });

  // SEO-09C.2 GATE A: content update from the production baseline to the approved proposals.
  test("A1 GATE A forward writes the approved content, is idempotent, and GATE B then accepts it", () => {
    resetFixture();
    const approved = contentHashes();
    resetToProductionBaseline();
    expect(contentHashes()).not.toBe(approved);
    const result = runFile("gate-a-forward.sql");
    expect(result.out).toContain("3 rows changed");
    expect(result.code).toBe(0);
    expect(contentHashes()).toBe(approved);
    expect(query("SELECT count(entity_a_id) + count(entity_b_id) + count(embedding) + count(embedded_at) FROM public.comparison_pages")).toBe("0");
    expect(query("SELECT count(*) FROM public.comparison_pages WHERE slug LIKE 'fixture-%' AND updated_at = '2026-01-01T00:00:00Z'")).toBe("5");
    for (const slug of SLUGS) {
      const row = query(`SELECT ${ROW_TOKEN_SQL} FROM public.comparison_pages c WHERE slug = '${slug}'`);
      expect(countOf(result.out, `SEO09C_A_POSTOP ${slug} ${row}`)).toBe(2);
    }
    const again = runFile("gate-a-forward.sql");
    expect(again.code).toBe(0);
    expect(again.out).toContain("nothing to change");
    const gateB = runFile("gate-b-forward.sql");
    expect(gateB.code).toBe(0);
    expect(state()).toBe(FINAL);
  });

  test("A2 GATE A forward aborts without writing on drifted content, an embedding or existing references", () => {
    const baselineHashes = () => { resetToProductionBaseline(); return contentHashes(); };
    const before = baselineHashes();
    query("UPDATE public.comparison_pages SET summary = summary || ' drift' WHERE slug = 'nvidia-vs-amd'");
    const drift = runFile("gate-a-forward.sql");
    expect(drift.code).not.toBe(0);
    expect(drift.out).toContain("A6 failed");
    expect(query("SELECT count(*) FROM public.comparison_pages WHERE content LIKE '%## Kilder%'")).toBe("0");

    resetToProductionBaseline();
    query("UPDATE public.comparison_pages SET embedded_at = now() WHERE slug = 'chatgpt-vs-claude'");
    const embedded = runFile("gate-a-forward.sql");
    expect(embedded.code).not.toBe(0);
    expect(embedded.out).toContain("A4 failed");
    expect(contentHashes()).toBe(before);

    resetToProductionBaseline();
    query("UPDATE public.comparison_pages SET entity_a_id = '0610fb12-3dac-4830-aa5d-ed83b33b09ae' WHERE slug = 'openai-vs-anthropic'");
    const referenced = runFile("gate-a-forward.sql");
    expect(referenced.code).not.toBe(0);
    expect(referenced.out).toContain("A3 failed");
    expect(contentHashes()).toBe(before);
  });

  test("A3 GATE A rollback needs the row tokens, restores the production baseline and aborts on later changes", () => {
    resetToProductionBaseline();
    const before = contentHashes();
    const forwardRun = runFile("gate-a-forward.sql");
    expect(forwardRun.code).toBe(0);
    const approved = contentHashes();

    const withoutTokens = runFile("gate-a-rollback.sql");
    expect(withoutTokens.code).not.toBe(0);
    expect(withoutTokens.out).toContain("post-operative baseline missing");
    expect(contentHashes()).toBe(approved);

    const result = gateARollbackWithTokens(forwardRun.out);
    expect(result.out).toContain("3 rows changed");
    expect(result.code).toBe(0);
    expect(contentHashes()).toBe(before);
    const again = gateARollbackWithTokens(forwardRun.out);
    expect(again.code).toBe(0);
    expect(again.out).toContain("nothing to change");

    // A later change that only moves updated_at invalidates the tokens.
    resetToProductionBaseline();
    const second = runFile("gate-a-forward.sql");
    query("UPDATE public.comparison_pages SET summary = summary WHERE slug = 'chatgpt-vs-claude'");
    const stale = gateARollbackWithTokens(second.out);
    expect(stale.code).not.toBe(0);
    expect(stale.out).toContain("A6 failed");
    expect(contentHashes()).toBe(approved);

    // With GATE B applied, GATE A rollback refuses until GATE B is rolled back.
    resetToProductionBaseline();
    const third = runFile("gate-a-forward.sql");
    expect(runFile("gate-b-forward.sql").code).toBe(0);
    const blocked = gateARollbackWithTokens(third.out);
    expect(blocked.code).not.toBe(0);
    expect(blocked.out).toContain("A3 failed");
    expect(contentHashes()).toBe(approved);
  });
});

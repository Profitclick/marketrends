# ORGANIC GROWTH LAUNCH – Autonomous Editorial Production V1

Status 9 Dec 2026: built and tested in isolation. Nothing applied to production: no migration, deploy, cron change, source registration, AI call or publication.

## What V1 is

A bounded pilot inside the existing collector (`fetch-and-process-feeds`); no second pipeline.

1. **Collect** – existing feeds and hourly fetch-only job, unchanged.
2. **Discover** (`discovery.ts`) – deterministic, no AI: registered source, freshness (72 h), materiality, documented Norwegian relevance, editorial area, corroboration, one candidate per event, URL and event de-duplication. Demand stays `unknown` until a measured signal is supplied.
3. **Evidence** (`source-evidence.ts`) – the official source page is read in the run; under 800 characters means no AI call.
4. **Reserve** (`reserve_editorial_pilot_attempt`) – persistent ledger: budget, limits, kill switch, expiry, concurrency, one attempt per source article ever.
5. **Generate** – one provider call, no retries, output capped at 4 096 tokens.
6. **Gate** (`editorial-gate.ts` after `publish-eligibility.ts`) – PUBLISH, REVIEW_REQUIRED or REJECT. Every figure in the article must exist in the source text; the model's own score never suffices.
7. **Publish** (`publish_editorial_pilot_article`) – the database publishes the draft itself, at most two per 24 hours.

## Server switches (all off by default)

| Variable | Effect when exactly `true` |
|---|---|
| `EDITORIAL_DISCOVERY_ENABLED` | candidate registry runs (`registry_only`) |
| `EDITORIAL_GENERATION_ENABLED` | generation path may run; otherwise HTTP 403 before any work |
| `EDITORIAL_AUTOPUBLISH_ENABLED` | publishing may happen (also needs generation and `auto_publish: true` in the request) |
| `EDITORIAL_PILOT_KILL_SWITCH` | any value except empty/`false` stops all three |

Database kill switch: `UPDATE public.editorial_pilot SET killed_at = now();`. Evergreen generators keep their own switch and stay off.

## Limits (maximums, enforced in code and in the database)

1 attempt and 1 publication per run · 2 attempts and 2 publications per rolling 24 h · 14 attempts per pilot · 7 days · no concurrent generation · no retries · a processed candidate is never generated again.

## Cost (credits; gateway catalogue read 9 Dec 2026)

| Call | Model | Input / output per token | Worst case per attempt |
|---|---|---|---|
| Article | `google/gemini-3.1-flash-lite` | 0.000001 / 0.000006 | 12 000 in + 4 096 out = 0.036576 |
| Duplicate check | `google/gemini-embedding-2` | 0.0000008 | 16 384 in = 0.013107 |
| Enrichment | `google/gemini-3-flash-preview` | 0.000002 / 0.000012 | 20 384 in + 2 048 out = 0.065344 |

Worst case per attempt 0.115027; 14 attempts 1.61. **Pilot budget ceiling: 2 credits**, stored in the ledger; a reservation that would pass it fails before any call. An unknown model price or missing usage blocks or stays charged at worst case. The previous generation model id (`google/gemini-2.5-flash-lite`) is retired at the gateway; the collector now names its listed replacement.

## PIPELINE-02.2 blockers

| Blocker | Status |
|---|---|
| Journal: branch SQL sat outside the Drizzle journal | Resolved in design: `sql/01` + `sql/02` go through the migration tool as one journaled migration. Registry SQL is byte-identical to the reviewed file (SHA-256 `655d8fa2…`). |
| Atomic transaction and timeouts | Resolved and tested (S01): one transaction, `lock_timeout 3s`, `statement_timeout 15s`, strict `CREATE` so a second application fails without changes. |
| Rollback | Resolved and tested (S01): `sql/rollback.sql`. |
| Manual two-draft pilot from 02.2 | Superseded by the V1 ledger; `bounded-generation.ts` stays an unwired offline contract. |
| Backup | **Open.** Daily backups, no point-in-time recovery; the latest backup has not been confirmed. Confirm one (or export) before applying. |
| Activation approval | **Open.** Not given. |

## Production order (each step needs approval)

1. Confirm a current database backup or take an export.
2. Deploy `fetch-and-process-feeds` from `main`. With no switches set it behaves as today for the hourly `fetch_only` job; any generation request now gets 403.
3. Apply `sql/01` + `sql/02` as one migration. Authorises nothing.
4. Run `sql/04-source-registration.sql`, then `sql/05-source-activation.sql`.
5. Verify: `dry_run`, hourly job unchanged, zero AI calls.
6. Set `EDITORIAL_DISCOVERY_ENABLED`; run `registry_only` twice (idempotent replay).
7. Run `sql/03-pilot-authorize.sql`; set `EDITORIAL_GENERATION_ENABLED`; one manual run **without** `auto_publish` → at most one draft. Review it.
8. Only then set `EDITORIAL_AUTOPUBLISH_ENABLED` and, if wanted, a schedule of at most two runs a day with `{"pilot_id": "…", "auto_publish": true}`. The hourly job stays `fetch_only`.

## Rollback

- Immediate: unset the switches or set the kill switch; or `killed_at` in the ledger.
- One article: `SELECT public.withdraw_editorial_pilot_article('<attempt id>');` (back to draft; nothing is deleted).
- Function: redeploy the version from commit `550a091`.
- Schema: `sql/rollback.sql`. Sources: `active = false` (see `sql/05`).

## After a publication

The article page is server-rendered with its canonical at once, and the News sitemap (rolling 48 h) is dynamic. The ordinary article sitemap is generated at build time, so a new article enters it at the next Publish. Historical dates are never changed.

## Tests

- `deno test --allow-env supabase/functions/fetch-and-process-feeds/` – parser, switches, budget, discovery, gate, evidence, registry.
- `ORGANIC_PG_BIN=<postgres bin> bun test scripts/organic-growth-sql.test.ts` – ledger SQL on a throwaway PostgreSQL (S01–S09).
- `bun scripts/source-verify.ts`, `bun scripts/candidate-sample.ts` – read-only evidence in `sources/` and `candidate-sample.json`.

Not exercised: the wired generation path end to end (it needs the ledger in a database and a paid call).

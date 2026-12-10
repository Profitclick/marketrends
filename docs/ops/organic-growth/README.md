# ORGANIC GROWTH LAUNCH – Autonomous Editorial Production V1

Status 10 Dec 2026, 00:12 UTC: **Gate A and Gate B are complete** (details in "Gate log" below). The database objects exist and are empty, and the function is deployed with every switch off. Not done: Publish, secret, cron change, source registration, pilot authorisation, AI call, article generation or publication. **PIPELINE-02.2 and autonomous publishing remain NO-GO.**

## Gate log

| Gate | Result | Evidence |
|---|---|---|
| A – schema (10 Dec 2026, about 00:06:47 UTC) | Applied | Migration `0016_organic_growth_v1_gate_a_registry_and_pilot_ledger` (journal idx 16; history row 17, hash `a5827cc2…c9f4` = SHA-256 of the file), `sql/01` + `sql/02` verbatim between two guard blocks that abort unless `lock_timeout` 3s and `statement_timeout` 15s hold in one transaction, the article baseline is 4 483 / 4 477 / 6 and no `editorial_*` object exists. Applied from `a865fc7`, recorded in commit `cb64596`. Four tables with RLS, 0 policies, 0 rows; no pilot authorised. The "NOT APPLIED" header inside `sql/02` is kept so the file stays byte-identical to the applied text. |
| B – function (10 Dec 2026, between 00:11:04 and 00:11:17 UTC) | Deployed | `fetch-and-process-feeds` only, from `main` `cb64596`; `supabase/` is identical to the reviewed `a865fc7` (empty diff). Deployed version **188** (`…e29247bc-f5ec-499d-8fc8-f419856bcef1_188`), submitted source SHA-256 `5c88a7be…eb2d`. No `EDITORIAL_*` secret exists, so discovery, generation and auto-publish are off. Live: unauthenticated and invalid-token requests get 401. After deploy: articles 4 483 / 4 477 / 6, editorial tables 0 rows, journal 17, cron jobs 3/6/7/8 unchanged, GSC `OBSERVATION_ONLY`. 69 function tests pass. |
| B – open checks | See hand-over | The 403 for a generation request needs an admin or scheduler caller and could not be sent from the build sandbox (no admin session; the scheduler helper is not callable from there). It is covered by code identity, the switch tests and the absent secrets. The first scheduled `fetch_only` run on version 188 is 01:00 UTC. |

## What V1 is

A bounded pilot inside the existing collector (`fetch-and-process-feeds`); no second pipeline.

1. **Collect** – existing feeds and hourly fetch-only job, unchanged.
2. **Discover** (`discovery.ts`) – deterministic, no AI: registered source, freshness (72 h), materiality, relevance for Norwegian readers, editorial area, media coverage, one candidate per event, URL and event de-duplication.
   - *Direct* relevance: Norwegian publisher or Norway named (1.0). *Indirect* relevance (0.8): a fixed rule names the channel – EEA regulation, global monetary policy, global markets and currency, oil-fund holdings, technology adoption, crypto market, payments and fintech, or an existing topic/entity/cluster name (`cluster_seed_nodes`, one bounded read). An international event is never rejected only because Norway is not mentioned; an item matching no rule is.
   - `topicalRelevance` is a keyword or graph-name match. It is not a measurement of topical authority.
   - Signals kept apart and never scored: `gscVisibility` (first-party, our own pages), `marketDemand` (always `unknown`: not measured anywhere), `external` (measured outside popularity or search interest, when a cached signal is supplied), `corroboration` (media coverage: other registered sources reporting the event in the same batch).
   - Press reports are marked `needs_primary_source`: they find and corroborate an event, facts come from the primary source. `route` suggests the content type (news, update, evergreen, comparison, academy, market_intelligence, tool); only `news` from an approved primary source enters the pilot.
3. **Evidence** (`source-evidence.ts`) – the official source page is read in the run; under 800 characters means no AI call.
4. **Reserve** (`reserve_editorial_pilot_attempt`) – persistent ledger: budget, limits, kill switch, expiry, concurrency, one attempt per source article ever.
5. **Generate** – one provider call, no retries, output capped at 4 096 tokens.
6. **Gate** (`editorial-gate.ts` after `publish-eligibility.ts`) – PUBLISH, REVIEW_REQUIRED or REJECT. The result separates four things (`assessment`):
   - *verified source evidence* – a figure counts only when unit, size, period, direction and subject all agree with one passage of the source text. A number that merely also appears in the source is not verification.
   - *structural validation* – format, limits, source, rights scope, duplicates.
   - *unverified claims* – wrong or missing unit, order of magnitude, currency, period, direction or subject; years absent from the source; legal, regulatory and sensitive financial statements (penalty, charges, conviction, fraud, lawsuit, sanction, insolvency, ban, decision, licence, entry into force, investigation, layoffs, write-down, takeover) whose statement or named parties are not in the source. All give REVIEW_REQUIRED.
   - *editorial judgement* – Norwegian context, advice language, graph relation, intent conflict.
   Statements without a figure, a year or a sensitive term are **not machine-verified** (`notMachineVerified`); PUBLISH means no rule found a blocker, not that every sentence is proven.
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

## Cost (credits)

Prices: Lovable AI Gateway model catalogue (`GET /v1/models`, `pricing.input.text` / `pricing.output.text`, first tier, standard service tier), read 9 Dec 2026, **valid until 8 Jan 2027** (`PRICE_SHEET`). After that date the cost is unknown and generation is blocked until the catalogue is read again. A model missing from `MODEL_PRICES` also blocks.

| Provider call per attempt | Model | Input / output per token | Worst case | In the ledger |
|---|---|---|---|---|
| Article (1 call, no retry, `max_tokens` 4 096) | `google/gemini-3.1-flash-lite` | 0.000001 / 0.000006 | 12 000 in + 4 096 out = 0.036576 | reserved at worst case, settled from reported usage |
| Duplicate check (1 embedding, input clipped to 20 000 characters) | `openai/text-embedding-3-small` | 0.00000008 | 20 000 in = 0.001600 | charged at worst case (usage not reported back) |

Worst case per attempt 0.038176; 14 attempts 0.53. **Pilot budget ceiling: 2 credits.**

Findings of this review:
- The ledger priced the duplicate check with a model the code does not call. It now prices the model actually called, and a test ties the two together.
- The immediate AI enrichment call (`enrich-article`) after a new draft was outside any hard token limit. It is **removed from the pilot path**. The hourly deterministic job (`deterministic_enrich_batch(100)` + `rebuild_article_clusters()`, cron job 7) links the article to existing topics, entities and clusters with no AI. AI enrichment is deferred, not needed for a draft or for the gate.
- No database trigger on `articles`, `article_topics` or `article_entities` makes a network call (checked 10 Dec 2026), and no other cron job calls a generator. Source page reads are plain HTTP, not provider calls.
- Not verified without a paid call: that the gateway counts reasoning tokens inside `max_tokens`. If reported usage is missing, the attempt stays charged at worst case.

## Production safety – status of the PIPELINE-02.2 blockers

Isolated tests do not close a production blocker. Status below says what is proven and how.

| Topic | Status | Basis |
|---|---|---|
| Migration mechanism | **Documented, not exercised for this change.** Lovable Cloud applies schema changes through its migration tool: complete SQL without `BEGIN`/`COMMIT`, the tool runs it as one transaction and records it in the migration history. `sql/01` + `sql/02` are written for that (no transaction statements). The sandbox database role is read-only, so nothing can be applied by accident from here. | Tool contract; the latest migration in this project (0015) was applied this way. |
| Atomicity and timeouts | **Tested in isolation only** (throwaway PostgreSQL, S01): one transaction, `SET LOCAL lock_timeout 3s`, `statement_timeout 15s`. Not proven on the production tool: that a failing statement rolls back the whole file and that `SET LOCAL` is honoured. First production step must therefore be the pure-`CREATE` file, where a partial apply is detectable and harmless. | `scripts/organic-growth-sql.test.ts` |
| Journal | Production history today: 16 Drizzle entries, 31 platform entries, no `editorial_*` table and no pilot function (read 10 Dec 2026). | Read-only query |
| No double application | The old PIPELINE-02.2 files were never applied (no objects, no journal entry). `sql/01` is byte-identical to the reviewed registry file (SHA-256 `655d8fa2…`); `sql/02` is `37155ae8…`. Both use strict `CREATE` (no `IF NOT EXISTS`), so a second application fails on the first statement and changes nothing. Before applying: re-run the object check and stop if any `editorial_*` object exists. The files on `release/pipeline-02-2` must not be applied in addition. | SQL review, S01 |
| Function deploy and rollback | Deploy `fetch-and-process-feeds` from the commit that contains this document (reported in the hand-over). Function rollback: redeploy from `550a091` (the version live today). | – |
| Can existing secrets or cron jobs reach the new code? | **No.** Secrets present: `CRON_SECRET`, `LOVABLE_API_KEY`, `NEWS_API_KEY`, `WEBZ_IO_API_KEY`, Search Console key – none of the four `EDITORIAL_*` switches exists, so discovery, generation and auto-publish are off. Cron job 6 sends `{"fetch_only":true}`, which returns before discovery, evidence and generation. Jobs 3, 7 and 8 do not call this function's generation path. A request body cannot turn a switch on. | Read-only queries 10 Dec 2026 |
| Rollback, first choice (non-destructive) | 1) unset switches or set `EDITORIAL_PILOT_KILL_SWITCH`; 2) `killed_at` in the ledger; 3) redeploy the previous function; 4) one article back to draft with `withdraw_editorial_pilot_article`; 5) sources `active = false`. Empty `editorial_*` tables may simply stay. | – |
| Destructive schema rollback | `sql/rollback.sql` drops the tables and functions. **Needs separate approval**, and a ledger export first. | – |
| Backup | **Open, unverified.** Lovable Cloud takes daily backups (no point-in-time recovery); the time of the latest backup cannot be read from here. | – |
| Independent export | **Not taken.** The migration only creates new objects, and registration only inserts rows, so the export that matters is `rss_feeds`, `source_library` and the `articles` id/slug/published columns. It can be produced read-only on request. | – |
| Activation approval | **Open.** Not given. | – |

## Minimal activation plan: one draft, no publication (each step needs approval)

1. Done – backup snapshot 9 Dec 2026 00:29:12 UTC confirmed and an independent export downloaded by the owner.
2. Done (Gate A) – `sql/01` + `sql/02` applied as one journaled migration.
3. Done (Gate B) – `fetch-and-process-feeds` deployed alone, switches off.
4. Gate C – register only the source of the chosen candidate (inactive → active for that one feed), e.g. SSB.
5. Run `sql/03-pilot-authorize.sql` with its two values changed to a budget of 0.05 credits (one attempt, worst case 0.038) and a 24-hour expiry.
6. Set `EDITORIAL_GENERATION_ENABLED=true` only. `EDITORIAL_AUTOPUBLISH_ENABLED` stays unset, so the gate can return at most REVIEW_REQUIRED and the article is stored as a draft.
   Gate C stopped here on 10 Dec 2026 before any production change: version 188 generates the strongest item of the run and falls through to the next one, so the article is not tied to the registered candidate. The fix (request must carry `candidate_id`; only that claimed candidate is generated) is in the repository and is NOT deployed; it needs a reviewed redeploy of this one function.
   Version 192 (candidate binding) was deployed and then stopped again before any production change: the registry used the old feed pre-score and RSS summary length, so no primary source could register as qualified. Fixed in the repository: registration and generation both use the `discover()` score, and evidence is read from the source page (`candidate-evidence.ts`). Isolated chain test with the four real candidates of 10 Dec (SSB, Fed ×2, SEC): 14/14 checks pass with 0 provider calls; reservation 0.038176 credits.
   6b. Set `EDITORIAL_DISCOVERY_ENABLED=true`, run `{"registry_only":true}` as admin, read the candidate id from `editorial_candidates`, confirm it is the chosen article.
7. One manual run by a signed-in admin with `{"pilot_id":…,"candidate_id":…}` and without `auto_publish`. Expected: at most one provider attempt, one draft, a ledger row with reported usage.
8. Unset `EDITORIAL_GENERATION_ENABLED`. Review the draft against its `processing_log.editorial_gate.assessment`. Nothing is published.

Auto-publish, schedules and further sources are separate decisions after that review.

## Rollback

- Immediate: unset the switches or set the kill switch; or `killed_at` in the ledger.
- One article: `SELECT public.withdraw_editorial_pilot_article('<attempt id>');` (back to draft; nothing is deleted).
- Function (isolated, no schema change, needs approval): the platform deploys the files in the working copy, so
  1. `git rm` the files added after `550a091` in `supabase/functions/fetch-and-process-feeds/` (`AGENTS.md`, `bounded-generation.ts`, `candidate-registry.ts`, `candidate-registry_test.ts`, `discovery.ts`, `editorial-gate.ts`, `pilot-controls.ts`, `pilot_test.ts`, `rss-parse.ts`, `source-evidence.ts`, `source-registry.ts`);
  2. `git restore --source=550a091 -- supabase/functions/fetch-and-process-feeds/index.ts supabase/functions/fetch-and-process-feeds/publish-eligibility.ts supabase/functions/fetch-and-process-feeds/publish-eligibility_test.ts` (`_shared/` is unchanged between `550a091` and `a865fc7`, so nothing else is touched);
  3. run `deno test --allow-env supabase/functions/fetch-and-process-feeds/`, commit, and deploy **only** `fetch-and-process-feeds`;
  4. verify a new version number, 401 without credentials, and the next hourly `fetch_only` run with zero articles.
  The `550a091` version never reads the `editorial_*` tables, so they can stay in place, empty. No Publish is needed.
- Sources: `active = false` (see `sql/05`).
- Schema (destructive, separate approval): `sql/rollback.sql`.

## How a new article is found by search engines (no SSR, routing or DNS change)

- **Crawlable internal links, at once:** the article page, the front page, its category page and (after the hourly deterministic pass) its topic, entity and vertical pages are server-rendered from the database on each request, so a published article is linked from crawlable HTML without a Publish.
- **Dynamic News sitemap:** `https://news-sitemap.marketrends.no/sitemap-news.xml` lists articles published in the last 48 hours, generated per request; it is the entry the sitemap index advertises.
- **Ordinary article sitemap:** `sitemap-articles-1.xml` is written at build time, so a new article enters it at the next Publish. Recorded as a separate maintenance task (`roadmap.md`): Publish on a regular cadence once articles are being published. No new sitemap architecture is built for this.
- Related-article links inside older articles are reconciled by the existing daily internal-link job. Historical dates are never changed.

## Tests

- `deno test --allow-env supabase/functions/fetch-and-process-feeds/` – parser, switches, budget, discovery, gate, evidence, registry.
- `ORGANIC_PG_BIN=<postgres bin> bun test scripts/organic-growth-sql.test.ts` – ledger SQL on a throwaway PostgreSQL (S01–S09).
- `bun scripts/source-verify.ts` – read-only source measurements in `sources/`.
- `bun scripts/candidate-sample.ts` – fetches the feeds and stores them in `candidate-items.json`; `SNAPSHOT=1 bun scripts/candidate-sample.ts` measures the stored data again, so rule changes are compared on identical input. Result in `candidate-sample.json`.

Not exercised: the wired generation path end to end (it needs the ledger in a database and a paid call).

## Candidate sample, before and after this remediation (same stored feed data, 9 Dec 2026 23:20 UTC)

| | Previous rules (`f28a5ce`) | Corrected rules, same 19 feeds | Corrected rules + 12 international feeds |
|---|---|---|---|
| Feed items / registered unique | 861 / 858 | 861 / 858 | 1 322 / 1 296 |
| Qualified candidates | 4 | 7 | 11 |
| – direct / indirect Norwegian relevance | 4 / 0 | 4 / 3 | 4 / 7 |
| – primary / press (needs primary source) | 4 / 0 | 7 / 0 | 7 / 4 |
| Eligible for the news pilot (approved primary source) | 1 | 4 | 4 |
| Rejected as outside editorial areas | 507 | 432 | 522 |
| Rejected for no documented Norwegian relevance | 198 | 102 | 259 |

New pilot-eligible candidates: two Federal Reserve releases from the December meeting and one SEC rule proposal on crypto assets, each with a readable source page (1 418–2 834 characters). The earlier published sample (22:32 UTC, 5 qualified) used a different fetch and is not comparable.

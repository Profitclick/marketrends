# Operational content intelligence 03 — registry integration and discovery activation proposal

Baseline: commit `1ebbc3c` (isolated discovery, 21 tests). Approving this plan approves the build work below within a ceiling of 1.0 credit. It does not approve deployment, scheduling or any production write; those remain a separate decision (section 6).

## 1. What was confirmed just now (read-only)

- The opportunity list (`opportunities`) has 494 rows: 60 from topics and 60 from entities with status `new`, and 374 imported keyword rows with status `research`.
- Its only unique constraint is the primary key `id`. There is no unique key on source, URL or keyword.
- Access: admins only, through `is_admin()`; no public read.
- The existing writer is `compute-opportunities`, which upserts on `id` and never deletes.
- `prepareDiscoveryBatch()` evaluates only the first three observations (`signals.slice(0, 3)`), so filtering happens after truncation instead of before.
- Scheduler today: job 6 fetch-only every 3 hours at minute 11; job 9 Norges Bank pilot 09:15 and 21:15 UTC; job 7 enrichment 09:41 and 21:41; job 8 daily 08:30; job 3 daily 06:00. None of these are touched.

## 2. Build steps (no production effect)

1. Selection fix. `prepareDiscoveryBatch()` evaluates the whole bounded cohort (up to 30), records a rejection reason for every rejected observation (invalid URL, stale, duplicate of an existing opportunity, duplicate of an existing article, off-topic), and only then selects at most three. Order among eligible rows is deterministic: topic match first, then points within the same snapshot, then source rank. Unknown values stay unknown.
2. Topic and Norwegian relevance. A deterministic keyword rule maps each observation to the priority areas (AI, fintech, investing, technology, business automation) or rejects it as off-topic. Norwegian relevance is set only by an explicit rule match; otherwise it stays `unknown`. Hacker News points are never used as Norwegian demand.
3. Registry mapping. A pure function turns a selected candidate into an opportunity row:
   - `id`: deterministic UUID derived from source name plus normalized target URL, so the same story always maps to the same row.
   - `source`: `content_discovery`; `status`: `research`; score, search volume and CPC: null.
   - `metadata.content_intelligence`: version, stable key, source ID, normalized URL, publication eligibility `BLOCKED_DISCOVERY_ONLY`, and an `observations` list (time, points, comments, rank, cohort) capped at the 14 newest entries.
   - A repeat sighting appends an observation to the existing row and never creates a second one.
4. Routing. A pure function assigns one of the six existing content engines and one outcome: `new_article`, `update_existing` (when an existing public page matches) or `research_only`. Discovery rows always resolve to `research_only` until the handoff evidence in section 5 is recorded. Score, evidence confidence and publication eligibility remain three separate values.
5. Mix guard. Operational rankings keep excluding research rows through the existing source split (`opportunitySources.ts`), extended to recognise `content_discovery`, with a test that discovery rows cannot enter the operational list or be dispatched by `orchestrate-content`.
6. Runner, prepared but not deployed. A `discover` action added to the existing `compute-opportunities` function rather than a new function. Dry run by default; writes only when the server switch is on and `dry_run` is explicitly false. Hard limits in code: 30 item reads, 3 new rows, 15-second shared deadline, no retries, no AI import. It records each run in the existing run journal.
7. Tests (isolated, with a fake database client): full-cohort filtering before selection, rejection reasons, idempotent registration, repeated run produces updates only, duplicate against existing opportunities and articles, observation cap, research-only classification, switch off means zero requests and zero writes, dry run means zero writes, discovery cannot authorise publication.

Affected files: `src/lib/contentIntelligence.ts`, `scripts/content-intelligence.test.ts`, `src/lib/opportunitySources.ts` and its test, `supabase/functions/compute-opportunities/index.ts` plus one shared helper, `roadmap.md`. No migration, no deployment.

## 3. Limitations to report before any migration is proposed

- URL-level deduplication is safe under concurrency without a migration, because the deterministic `id` rides on the existing primary key.
- Event-level deduplication (two different URLs about the same event) is not guaranteed by any constraint. It will be a best-effort title comparison at selection time, and stated as such. A stronger guarantee would need a new unique column, which is not proposed here.
- The 11 existing groups of rows with the same normalized keyword are left as they are.

## 4. Proposed production discovery configuration (as you specified)

```text
Source                 official Hacker News API only
Executions             2 per day, 07:25 and 19:25 UTC (clear of all existing jobs)
Item reads             max 30 per execution (+1 list read)
New research rows      max 3 per execution (max 42 over the period)
Evaluation period      7 days from activation, then the job is removed
AI calls               0
Retries                0
Deadline               15 seconds shared
Generation             none
Publication            none
Emergency stop         server switch (absent or not "true" = off), plus removing the job
```

Scheduler requirement: one new job using the existing `cron_invoke` mechanism with the body `{"action":"discover","dry_run":false}`. Jobs 3, 6, 7, 8 and 9 are unchanged.

Stop conditions: any non-OK source response, deadline exceeded, a write that fails, more than 3 new rows in a run, any row with a status other than `research`, any AI call recorded, or day 7 reached.

Rollback: turn the switch off, remove the one job, and optionally delete rows where source is `content_discovery` (they are isolated by source and referenced by nothing). Code rollback is a revert of the build commits.

Still open before activation: written confirmation of the Hacker News API conditions for storing item IDs, counts and link URLs. Only those fields would be stored; no article text.

## 5. Editorial handoff (documented, not built)

A research row can become an editorial candidate only when an admin records all of: verified primary sources, verified event date, evidence for material claims, source rights, Norwegian relevance, original reader value, coverage assessment, duplicate-event check and chosen format. Even then it enters the existing path: the source must be in the source contract with confirmed reuse terms, the feed must be exactly authorised, and the existing editorial gate and ledger decide. A discovery row never carries generation or publication permission, and no shortcut is added.

## 6. Decisions required after the build

- GO or NO-GO to deploy the `discover` action.
- GO or NO-GO to add the one scheduled job and turn the switch on for seven days.

## 7. Unchanged

Norges Bank pilot runs to its expiry on 27 Dec 00:58 UTC with no changes. The SSB successor stays a separate proposal. GSC remains observation-only. PIPELINE-02.2 remains NO-GO. No external editorial research in this task.

## 8. Budget

Ceiling 1.0 credit. Usage is read before the first change and again after step 3; work stops at 0.7 recorded, delivering the smallest tested increment (steps 1 to 3 first).

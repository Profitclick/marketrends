# Targeted Foundation Remediation (9 Dec 2026)

Baseline `ae26239`. Gates 1 and 2 are code and tests only. Nothing here was deployed,
published or migrated, and no AI Gateway call was made. PIPELINE-02.2 remains NO-GO.

## Gate 1 – public credibility and homepage
- Headings on ranked lists come from `src/lib/discoveryLabels.ts`. A readership heading
  ("Mest lest …") can only be produced once a measured source is registered in
  `MEASURED_READERSHIP_SOURCES`; today the list is empty.
- `CentralStories` (was `MostReadToday`) and `EditorsPicks` rank by related-article links and
  say so. `TrendingTopics` ranks by internal coverage and says so. The sidebar list is "Flere nyheter".
- Homepage order: hero → headlines → categories → last 24 hours → recommended → central
  stories → topics → sidebar → "Fordypning" (verticals, guides, comparisons, Academy, tools).
  `planHomepage()` puts each article in at most one primary section.
- Removed after confirming no references: `PopularNow`, `MarketPulse`, `MostReadThisWeek`.
- Test: `scripts/discovery-claims.test.ts`.

## Gate 2 – growth engines
- `compute-opportunities`: correct columns (`topics.category_hint`, `entities.type`; `guides` has no
  `topic_id`). Search demand, volume, difficulty, CPC and competition are null/"unknown". Search
  Console data is stored as first-party visibility and does not move the score. One upsert, no delete.
- `compute-search-intents`: same column fix; whole archive read in bounded pages; duplicates against
  articles, knowledge pages, guides, comparisons and live intents; canonical clusters from
  `cluster_seed_nodes`; only pending/skipped rows are rewritten.
- `orchestrate-content`: dry run unless `{ "dry_run": false }`; claim with a persistent execution id;
  status from the verified generator reply (`dispatching`, `in_progress`, `done`, `blocked`, `failed`,
  `uncertain`). Only knowledge pages for topics are dispatched: the guide and comparison generators
  work from fixed seed lists and refuse targeted requests.
- Generators confirm the database write before counting a page as generated.
- Tests: `deno test` in `compute-opportunities`, `compute-search-intents`, `orchestrate-content`.

## Gate 3 – source foundation (read-only findings)
- The daily open-data job (cron job 3) has reported "succeeded" 387 times since 11 Nov 2025. That
  only means the request was queued. `supabase/functions/ingest-open-data/` holds no code in the
  repository, the function has no logs, and all 7 `data_sources` rows have never been fetched.
- `source_library` and `datasets` are empty. `rss_feeds`: 38 rows, 9 active, 7 hosts listed more than
  once, no fields for identity, rights or reliability.
- Smallest next step (needs approval): fill `source_library` with verified sources and keep
  provenance in its `metadata`; link feeds by host; no new tables.

## Gate 4 – PIPELINE-02.2 (read-only findings)
- Branch `release/pipeline-02-2` (`880c775`) forks from `230f8b2`. Files changed on both sides since
  then: only the two platform-generated files under `src/integrations/supabase/`. No merge was run.
- Its two SQL files sit in `supabase/migrations/`, outside the Drizzle journal, which now has 16
  entries on main (through `0015_restrict_authors_read_to_admins`) against 15 on the branch.

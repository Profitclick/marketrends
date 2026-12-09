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

## Release readiness (9 Dec 2026)

- **Server-side generation switch.** `_shared/generation-gate.ts`: `orchestrate-content` and the three generators run a real (non-dry) request only when the function environment has `EVERGREEN_GENERATION_ENABLED` set to exactly `true`. The secret is not set, so generation is off. A refused request returns HTTP 403 with `generation_disabled: true` before any run lock, claim, guard log, AI call or write. Dry run stays available; while the switch is off the generators' dry run uses the deterministic duplicate layers only (no AI request), so a semantic verdict reads REVIEW_REQUIRED.
- **No automatic publication.** The three tables default `published` to true. Every generator upsert now writes `published: false` explicitly; a regenerated page (`allow_update`) also returns to draft. Publishing is a separate editorial action. No migration was made.
- **Deploy order.** 1) deploy the six functions (`compute-opportunities`, `compute-search-intents`, `orchestrate-content`, `generate-knowledge-pages`, `generate-guides`, `generate-comparisons`); 2) confirm an unauthenticated call returns 401 and leave the switch unset; 3) Publish the frontend. Never Publish first: the old orchestrator ignores `dry_run`.
- **Rollback.** Functions: restore the six folders and `_shared` from `ae26239` (`git restore --source=ae26239 -- supabase/functions/<name>`) and deploy them again; frontend: restore `ae26239` and Publish. If only the frontend is rolled back, the new functions stay safe (dry run by default, switch off).

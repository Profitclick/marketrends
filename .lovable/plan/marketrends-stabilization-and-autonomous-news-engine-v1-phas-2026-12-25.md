# Marketrends: Stabilization and Autonomous News Engine V1 — Phase A report and plan

Read-only inspection at 25 Dec 2026, 12:34 UTC. Nothing was changed, deployed or triggered.

## 1. Verified current state


| Item                                      | Result                                                                                                                             | Status                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| GitHub `main`                             | `5d35852`, identical to the project                                                                                                | verified                                   |
| Uncommitted changes                       | none                                                                                                                               | verified                                   |
| Production commit                         | not directly observable; the live homepage HTML carries the lead-story markup introduced in `5d35852`                              | reported, not proven                       |
| Live HTTP                                 | `/` 200, `/ai` 200, `/cluster/ai` 308 to `/ai`, nonexistent path 404, `/dashboard` noindex,nofollow, sitemap index 200, robots 200 | verified                                   |
| Homepage canonical                        | exactly one, `https://marketrends.no/`                                                                                             | verified                                   |
| News sitemap                              | 200, zero URLs                                                                                                                     | verified                                   |
| Google (stored result)                    | homepage "Submitted and indexed", last crawl 12 Dec; 1 click, 197 impressions 25 Nov to 22 Dec                                     | verified, observation only                 |
| Articles                                  | 4 475 published, 10 unpublished; newest published 10 Dec 2026; 0 in the last 7 days                                                | verified                                   |
| Feeds                                     | 11 active of 40; last fetch 25 Dec 12:11 UTC                                                                                       | verified                                   |
| Gate and build in the repository          | `gate-2026-12-19-named-party-attribution`, `feed-auth-2026-12-20`                                                                  | verified in code; deployed copy not probed |
| Generation, autopublish and kill switches | values not read                                                                                                                    | unknown                                    |
| Credits                                   | 48.60 remaining (top-up only; daily 0.00); 337.14 used this billing period                                                         | verified                                   |


Scheduled jobs (all active):


| Job | Schedule (UTC)           | What it does                                 |
| --- | ------------------------ | -------------------------------------------- |
| 3   | 06:00 daily              | open data ingestion                          |
| 6   | minute 11, every 3 hours | feed collection, `fetch_only: true`          |
| 7   | 09:41 and 21:41          | deterministic enrichment and cluster rebuild |
| 8   | 08:30 daily              | GSC sync and internal links                  |
| 9   | 09:15 and 21:15          | Norges Bank pilot `1a39e9fa…`, autopublish   |


## 2. Reusable as is

Source registry, candidate registry, ledger reservation, exact-feed authorization, editorial gate, atomic publish function, `planHomepage()`, route loaders (homepage reads fresh articles on every page open, ordered by creation time), sitemap generator, news-sitemap Worker, SSR audit and regression scripts. No new pipeline is needed.

## 3. Confirmed defects and limitations

1. Duplicated brand in titles. `src/lib/routeHead.ts` only skips the suffix when the title contains "Marketrends.no", so a title ending in "| Marketrends" becomes "| Marketrends | Marketrends.no". Mechanism confirmed in code.
2. The site is not living. No article has been published since 10 Dec, so the latest-news section and the news sitemap are stale or empty. This is a publishing-supply problem, not a homepage defect.
3. No first-publication timestamp. `articles` has only `created_at` and `updated_at`; ordering uses `created_at`. Pilot articles are created and published in the same run, so the gap is small, but an article held in review and published later would show its creation time.
4. Job names 6 and 7 no longer describe their schedules (cosmetic, no action proposed).

Not confirmed as defects: routing, canonicals, redirects, 404 handling, sitemap architecture. No change proposed there.

## 4. Norges Bank pilot result

- Window 20 Dec 00:58 to 27 Dec 00:58 UTC; budget 0.55 credits; 1 publication per 24 h; feed `52e8ce29…`.
- 10 scheduled runs, all successful technically, each ending `no_registered_candidate`.
- 0 registered candidates, 0 reservations, 0 AI calls, 0 credits, 0 articles.
- Three runs remain before expiry (25 Dec 21:15, 26 Dec 09:15 and 21:15).
- Verdict: budget and safety limits held, but publishing quality is **not demonstrated**. Whether the cause is no new press releases over Christmas or a filter that rejects every item is **not confirmed**; step 1 below settles it.

## 5. Proposed work, in order

Step 1. Read-only pilot diagnosis (no approval needed beyond this plan)

- Read the stored registry details of the last runs and the five current feed items; classify each as too old, already covered, out of scope or blocked by a rule.
- Probe the deployed function version (`version_probe`, zero AI calls) and list which switch names are set.
- Outcome decides whether the successor needs a rule fix or only more source activity.

Step 2. Title fix (small code change)

- `src/lib/routeHead.ts`: one central helper that strips any trailing "| Marketrends" or "| Marketrends.no" and appends the brand once; use it in both title builders.
- New test covering no suffix, "Marketrends" suffix and "Marketrends.no" suffix.
- No database titles rewritten.

Step 3. Stabilization check (read-only)

- Run the existing SSR audit and regression tests against a sample of homepage, category, article, guide, entity and calculator pages; repair only what fails.

Step 4. Homepage

- No layout change (design freeze; `5d35852` preserved). The homepage already updates on page open once articles exist.
- Verify source and category diversity and once-only placement in `planHomepage()` with its tests; change only if a test shows a real gap.

Step 5. Successor publishing configuration (prepared, not activated)

- Let the Norges Bank pilot expire on 27 Dec; pause job 9 after expiry rather than leave it firing against an expired authorization.
- Source assessment, read-only, for Norges Bank, SSB, Finanstilsynet, Regjeringen, Oslo Børs, ECB, ESMA and the European Commission: feed stability, timestamps, exact feed id, documented reuse terms. Only sources with documented terms are recommended; the rest stay discovery-only.
- The current ledger enforces one pilot, one feed, one publication per 24 h. Your proposed ceilings (2 publications and 4 attempts per 24 h across several feeds, 7 days) need a database change so limits are counted across the whole authorization. Until that exists, the safe successor is one new single-feed pilot per approval.

Step 6. Approval gate

- Present evidence, exact changes, budget, risks and rollback; nothing is published or activated before your approval.

## 6. Acceptance tests


| Test                                                                         | Result today                                 |
| ---------------------------------------------------------------------------- | -------------------------------------------- |
| Valid pages 200, unknown 404, legacy cluster redirect, private pages noindex | pass                                         |
| One canonical on the homepage                                                | pass                                         |
| News sitemap reachable                                                       | pass, but empty                              |
| Title brand appears once                                                     | fail (to be fixed in step 2)                 |
| Latest news reflects new articles                                            | not testable, nothing published since 10 Dec |
| Autonomous publication end to end                                            | not demonstrated                             |


## 7. Approvals needed from you

- Publish the title fix (frontend only).
- Pause job 9 after 27 Dec 00:58 UTC.
- Any new source, budget, window or limit for a successor pilot.
- The database change for combined limits, if you want multi-feed publishing.
- Optional: a first-publication timestamp column.

## 8. Rollback

- Title fix: restore the previous version of one file and republish.
- Publishing: the kill switch stops generation at once; pausing job 9 stops scheduling; a published pilot article is withdrawn through the existing withdrawal record. No step in this plan removes data.

## 9. Credits

- Remaining: 48.60. This inspection's exact cost is not observable from inside the turn; it used five read-only lookups and stays within the 1.0 ceiling as far as can be judged.
- Steps 1 and 3 are read-only; step 2 is one small change. AI generation cost stays zero until a successor is approved.

## 10. GO / NO-GO


| Phase                                | Decision                                         |
| ------------------------------------ | ------------------------------------------------ |
| A Verify state                       | done                                             |
| B Stabilization                      | GO for the title fix and read-only audit         |
| C Homepage                           | NO-GO for redesign; GO for verification only     |
| D Discovery                          | GO read-only source assessment; fetch-only stays |
| E/F Autonomous publishing            | NO-GO until pilot diagnosis and your approval    |
| G News sitemap                       | no change; works, empty for lack of news         |
| H Archive review queue (60 articles) | untouched; separate approval per article         |
| I SEO                                | title fix only                                   |
| J Performance                        | NO-GO until measured                             |
| GSC                                  | observation only                                 |
| PIPELINE-02.2                        | NO-GO                                            |


## Technical details

- Title helper: normalize with a single pattern for a trailing `| Marketrends` or `| Marketrends.no` (case-insensitive, optional spaces), then append `| Marketrends.no`; used at lines 18 and 96 of `src/lib/routeHead.ts`.
- Combined limits would extend `reserve_editorial_pilot_attempt` and `publish_editorial_pilot_article` to count attempts and publications per authorization across feeds, with `PILOT_LIMITS` updated in the same change.
- Optional timestamp: `articles.published_at`, set once by the publish function and never updated; loaders would order by it with `created_at` as fallback.  
  
Proposed successor publishing policy: maximum 2 automatically published articles per rolling 24 hours, authorization period 14 days, exact approved feed identities, persistent approved budget, mandatory editorial validation, no forced publication, explicit owner approval required before activation.
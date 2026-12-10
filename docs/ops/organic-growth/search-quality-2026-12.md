# Marketrends Search Quality Standard — 2026-12-10

Status: project editorial/SEO policy and acceptance criteria. Not a Google ranking formula or proof of runtime compliance. Applies to all six content engines. Existing GATE D and PIPELINE-02.2 NO-GO remain binding.

## Provenance

Primary: supplied Google Search Quality Evaluator Guidelines, 10 Dec 2026, 189 pages; changelog p.189. Secondary: supplied Search Engine Roundtable article by Barry Schwartz, 10 Dec 2026, on the update (PDF and MHTML are copies of the same article, not independent evidence). QRG §0.1 (p.6) explains that individual ratings do not directly affect search rankings. The December changes clarify query interpretation, intent and multipart queries, add outdated and mildly misleading content guidance, and refresh examples. Do not call this a new ranking algorithm or GEO-specific rule.

## Permanent editorial/search rules

| ID | QRG section/page | Marketrends policy |
|---|---|---|
| SQ-01 | §2.2, §3.2 (10, 21), §5.2.2 (62) | Define reader purpose first. Put the answer, event or useful function prominently near the top. Original explanation, verified Norwegian relevance and practical utility outrank length. Never pad to hit a word target. |
| SQ-02 | §2.3, §3.4–3.4.1, §4.4 (11–13, 26–28, 34–35) | Consequential finance, tax, legal and regulatory content requires high trust/YMYL scrutiny. Require evidence for material claims; preserve subject, unit, currency, period, direction, uncertainty and effective date. Unresolved consequential claims, investment advice and speculative analysis stay REVIEW_REQUIRED. Trust cannot be manufactured by AI scores, schema or invented credentials. |
| SQ-03 | §5.2.3, §4.5.3 (37, 62) | Misleading title, ingress, metadata or body claims require review even when not seriously harmful. Distinguish proposal from decision, company claim from independent fact, preliminary from final data, historical fact from current status. No invented popularity, experience or expertise. |
| SQ-04 | §9.4, §18 (91, 164–165) | Separate historical snapshots from current-intent content. Preserve real first publication date; visible modification date changes only for editorial changes, not enrichment, rebuilds or calendar rollover. Older useful news need not be refreshed or removed merely due to age. Current rates, prices, laws and products need verified as-of context; state limits or review if unavailable. |
| SQ-05 | §12.3–12.7, §12.7.6, §13.2.3, §14 (98–112, 126, 149) | Separate interpretation (subject meaning), intent (task) and multipart requirements. Answer material requirements together on the existing suitable canonical where supported. Distinct tasks may use linked pages. No keyword-permutation pages. HM+ is a special rater category for two strong intents, not an SEO score or requirement to target multiple intents. |
| SQ-06 | §4.6.5–4.6.7, §5.2.1–5.2.2 (42–44, 61–62) | Reject low-value scaled rewriting, stitching, translation and filler. Source attribution alone does not create added value. AI is a tool, not a quality verdict. Licensed/syndicated content has distinct rights and editorial treatment; do not infer permission. |
| SQ-07 | §2.5.2–2.5.3, §3.3–3.4, §4.5.3, §5.3 (16–18, 22–28, 37–38, 62) | Show true publisher/author, accessible contact/corrections, relevant verified credentials, source attribution and commercial disclosure. No fabricated reputation or firsthand tests. Ads must not obstruct main content. Affiliate links are forbidden in pure news under existing project policy. |

## Integration with existing content engines

- News: apply SQ-01–04/06 in existing writer prompt and review gate; use verified source links, event/observation dates, factual caveats. A short evidence-backed report is preferable to filler. If it cannot pass current minimum-length gate, keep it for review; any gate change requires its own tests and approval.
- Evergreen/academy: answer material questions directly; update an existing canonical where appropriate instead of creating variants. High-risk advice needs qualified review.
- Market intelligence/tools: expose as-of date, period, unit, source, methodology and live/delayed/historical status. Verify calculations; never fabricate unavailable values.
- Comparisons: cover relevant dimensions (Norwegian availability, fees, eligibility, risks, regulation) only with evidence. Distinguish researched from actually tested; preserve independence and commercial disclosure.
- Discovery/intent: reuse canonical and topic/entity/cluster graph plus existing duplicate checks. Unresolved parts of a multipart request are explicit; use existing links or review, not invented answers. No QRG score or extra AI calls.
- SEO/AEO/GEO: preserve SSR, canonical, useful headings, concise answer and source links. Do not generate AI-only text, synthetic entities or special schema purely for GEO. QRG is not a citation guarantee.
- Growth: GSC OBSERVATION_ONLY; separate page/query datasets. Measure actual property totals, index/crawl state, qualified traffic and conversions where available. No automatic edits or pruning based on weak signals.
- Archive: no mass rewriting, re-dating, deindexing or embeddings because of this update. Prioritize evidenced high-risk/current-intent defects, keep useful historical news.

## Existing GATE D acceptance cases

Project regression/review criteria, not Google tests. Use existing tests and review paths, no new service. Where deterministic checks cannot establish truth, require editorial review.

| Case | Expected |
|---|---|
| Older news clearly dated, no current-status claim | Preserve original date; age alone does not justify rejection. |
| Current rate, price, fee, version or legal status stale/unknown | Verify authoritative as-of evidence or REVIEW_REQUIRED. |
| Draft published later than created; graph-only edit | Actual first publication date, no artificial editorial modification; verify HTML, JSON-LD and sitemaps. |
| Correct number with wrong period/currency/subject/direction; proposal described as enacted; preliminary data described as final | REVIEW_REQUIRED or REJECT according to risk. |
| Title asserts fact absent from body/evidence | REVIEW_REQUIRED. |
| Composite intent requiring Norwegian availability AND fees AND risk | Existing canonical covers supported parts; unresolved requirements explicit; no duplicate URLs. |
| Low-value paraphrase, filler or false firsthand test | REVIEW_REQUIRED/REJECT. |
| Short genuine primary-source report | Write only useful supported content; existing gate may require review. |
| Missing source rights, evidence, budget, duplicate checks or authorization | Existing fail-closed gates unchanged. |

## Release and maintenance

This patch updates project policy and writer instructions only. Claim-level validation, true publication dates, sources, ledger, regression tests and production readiness remain in GATE D. No migration, cron, secret, AI call or deploy is authorized here. Future Google updates: record source version and section, retain only relevant improvements to reader outcomes, trust and measurable operating value.

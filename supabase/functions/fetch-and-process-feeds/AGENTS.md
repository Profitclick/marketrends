# fetch-and-process-feeds: pilot rules

- Discovery relevance is direct (Norwegian source or Norway named) or indirect through a named rule in `INDIRECT_RELEVANCE`; keyword and graph matches are `topicalRelevance`, never called authority. Why: international events matter without naming Norway, and a keyword hit measures nothing.
- GSC visibility, market demand, outside popularity, search interest and media coverage are separate signal fields and none enters the discovery score. Why: first-party visibility is not market demand.
- The editorial gate verifies a figure only when unit, size, period, direction and subject agree with one source passage; sensitive statements need the statement and parties in the source. Why: a matching number alone let wrong facts through.
- `autoPublish` needs a `licence` (terms page, date, wording, exclusions) and `evidencePaths`; source images are never stored. Why: reuse terms cover named pages, not a whole institution or its images.
- `PILOT_MODELS` lists every provider call of an attempt with the model actually called, priced in `MODEL_PRICES` under a dated `PRICE_SHEET`; the pilot path makes no AI enrichment call. Why: an unpriced or expired price is an unknown cost.
- A generation request names one `candidate_id` from the registry; the run generates only that candidate (matched by `editorial_source_key`, claimed before the source page is read) and never falls through to another item. Why: the article written must be the candidate that was registered and approved.

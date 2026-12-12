# Gate D – Editorial precision and seven-day readiness

## Release evidence (12 Dec 2026)

Development complete; **production activation NO-GO** until separately approved deployment and live acceptance. No production changes or provider calls in this completion. Prior implementation: `b6c81ad`; regression/SQL artefacts: `2fbe7a6`. The final completion commit is reported in the hand-over (not embedded in its own file).

- 88/88 Deno function tests passed with `--allow-env --allow-read`.
- 12/12 tests, 162 assertions, passed with PostgreSQL 17.12 in a throwaway local database. The suite was rerun after using Gate C's actual 0.010799-credit cost.
- S10/S11 compose registration, strongest qualified selection, reservation before claim, draft writing and ledger completion with actual SQL; no provider calls. They cover limits, replay protection, no lost candidate when daily limit blocks, 14 total attempts, budget and expiry. S01–S09 cover transaction rollback, permissions, concurrency, two daily publications, kill switch and withdrawal.
- The scheduled test reproduces the production ordering using shared helpers; it does **not** execute the complete deployed HTTP handler or prove a production scheduled publication.
- SSB regression: original pilot's 44/15/208 billion NOK verify with source context; altered amount, magnitude, currency, direction, period and swapped increase/level fail. Analyst/trend/savings-drawdown and invented cause claims require review. Corrected draft has no machine blockers, but switch-off yields REVIEW_REQUIRED.
- Machine passage matching is not a guarantee of editorial truth. Non-numeric claims and causal explanation still need editorial review; deterministic matching is conservative, not general language understanding.

## Exact activation plan – not executed

Each production action requires separate approval; stop on a failed precondition.

1. Review the final commit and test evidence. Confirm a recent backup and independent export suitable for the activation date; previously owner-confirmed snapshot was 9 Dec 2026 00:29:12 UTC and export `bucket-database_export_09_12_26-files.zip`. No tested restore/PITR is claimed. Read current article/ledger baselines, singleton pilot id, closed state, source licences, existing cron and journal; do not recreate schema or journal entries.
2. Deploy **only** `fetch-and-process-feeds` from the reviewed completion commit, with discovery, generation and autopublish disabled. Record version, source hash and UTC time. Verify authenticated 403 `generation_disabled`, and scheduled fetch-only completion with zero AI/creations/publications. No frontend Publish.
3. Enable only separately approved primary-source feeds with current documented licence scope and readable evidence. Use the existing source contract, source library and feed tables; no bulk registration or feed-rotation changes. The chosen candidate must be present in that invocation's feed batch and persistently qualified before any attempt.
4. Execute prepared `sql/06-pilot-seven-day.sql` once via the approved owner SQL mechanism; it is an UPDATE, not a new migration. Require exactly one returned existing Gate C pilot id, 0.55 budget, seven-day expiry, inherited Gate C attempt/cost, and no active attempt. If zero rows return, stop. Do not insert a second pilot, delete attempts, reset costs or use `03` defaults. Automatic expiry is enforced on reservation/publication; external switch cleanup at expiry is still an operational action.
5. After separate scheduling approval, add only one bounded pilot schedule using existing scheduler authentication. Proposed cadence `0 9,21 * * *` (UTC), body `{"pilot_run":true,"pilot_id":"<verified existing Gate C UUID>","auto_publish":true}`. Resolve the UUID from step 4; never send a placeholder. Enable discovery and generation and, only if explicitly authorised for automatic publication, autopublish. Hourly job 6 remains unchanged with `fetch_only:true`; GSC stays OBSERVATION_ONLY. The ledger limits are rolling, not calendar-day quotas.
6. Verify the first scheduled invocation end-to-end: same candidate registered → selected → reserved → claimed → at most one generation → gate → draft/approved publication → ledger completion. No retry/fallback after selecting a candidate. Missing evidence, duplicate, exhausted budget, expiry, unknown cost, claim mismatch or ledger failure means stop and disable the pilot for investigation; no repeated paid verification.
7. Monitor each run and stop immediately on discrepancies. At expiry (or early stop), disable/remove all three enable switches, set `killed_at`, disable the new pilot job and its additional feeds; preserve hourly fetch-only. Confirm no in-flight reservations, unchanged historical articles and GSC, and journal unchanged. Do not enable PIPELINE-02.2 or evergreen generation.

The prepared corrected existing draft is **not** an activation prerequisite that may be written implicitly: a production update of that draft needs separate approval, preserving its id/slug and `published=false`.

## Cost and hard safeguards

- Proposed authorisation 0.55 credits, not the schema's general maximum of 2.
- At most 1 attempt and 1 publication per invocation; 2 attempts and 2 publications per rolling 24 h; 14 attempts total, including Gate C. Thus at most 13 **new** attempts. Seven days from reauthorisation; no concurrency, retries or processed-source replay.
- Full reservation 0.038176 per attempt precedes any provider call: generation 0.036576 plus duplicate embedding 0.001600. No AI enrichment; no source images.
- Gate C actual cost remains 0.010799: `0.010799 + 13 × 0.038176 = 0.507087`, leaving 0.042913 of 0.55. If Gate C usage is unavailable, use its reservation: `14 × 0.038176 = 0.534464`, still below 0.55. These are bounds, not measured future costs.
- Model prices read 9 Dec 2026; valid before 8 Jan 2027 UTC. Expired/missing prices block calls; absent usage remains charged at reserved worst case. Activation after that date requires reviewed price evidence, not assumptions.
- Rights, freshness, >=800 characters of primary evidence, allowed final host/path, exact source identity, duplicate check and editorial gate remain mandatory. Only a PUBLISH outcome may call the publishing RPC; uncertain facts remain drafts.

## Non-destructive rollback

1. Disable discovery/generation/autopublish or enable the existing kill switch; set `editorial_pilot.killed_at` via approved owner access.
2. Disable only the new pilot job and newly enabled feeds. Keep job 6 fetch-only and GSC unchanged.
3. Withdraw an unwanted pilot publication with `withdraw_editorial_pilot_article(attempt_id)`; retain article, candidate and ledger audit records.
4. If function rollback is separately approved, redeploy only the prior reviewed Gate C implementation `9815dd0ad60cc888a2360da8a841efc32730d9f9` with switches off; verify version and fetch-only behavior. The deeper pre-pilot rollback to `550a091` is documented in README. No schema rollback, deletions, history rewriting or migration replay.

## Corrected draft – prepared only, not written to production

Article id: `4208559f-a59d-4c4d-836a-71a7fb8b7f4c`  
Slug: `hoye-energipriser-lofter-bni-husholdningenes-sparerate-faller`  
Published: `false`  
Editorial status with enable switches off: **REVIEW_REQUIRED**.

## Høye energipriser løfter BNI – husholdningenes sparerate faller

**Ingress:** Bruttonasjonalinntekten (BNI) økte med 2,8 prosent i 3. kvartal 2026, trukket opp av høye olje- og gasspriser, ifølge Statistisk sentralbyrå (SSB). I samme kvartal falt husholdningenes sparerate fra 6,8 prosent i 2. kvartal til 3,4 prosent i 3. kvartal.

### Bakgrunn
SSB opplyser at bruttonasjonalinntekten økte med om lag 44 milliarder kroner i 3. kvartal. Ifølge SSB skyldes oppgangen i hovedsak høyere priser på olje og gass, som byrået ser i sammenheng med krigen i Midtøsten og usikkerhet rundt skipstrafikken gjennom Hormuzstredet. Alle kvartalstallene er sesongjusterte.

Bruttonasjonalprodukt i løpende priser steg med 4,5 prosent i 3. kvartal. Økte formuesutgifter til utlandet dempet veksten i bruttonasjonalinntekten, ifølge SSB.

Husholdningenes disponible inntekt falt med 1,6 prosent i 3. kvartal. SSB skriver at nedgangen må sees i sammenheng med en vekst på 3,8 prosent kvartalet før, da aksjeutbyttene var høye. Holdes aksjeutbyttene utenom, vokste husholdningenes disponible inntekt 0,4 prosent i kvartalet, omtrent i takt med prisstigningen. Husholdningenes disponible realinntekt uten aksjeutbytter utviklet seg dermed flatt.

Husholdningenes konsum økte med 2,0 prosent i 3. kvartal, målt i løpende priser. Varekonsumet vokste mest, blant annet som følge av økte kjøp av matvarer, klær og sko samt biler. SSB oppgir at høyere konsum i kombinasjon med redusert disponibel inntekt bidro til at spareraten falt. Spareraten inkluderer også sparing i kollektive pensjonsordninger.

En stor del av inntektene fra olje- og gassutvinning tilfaller staten gjennom petroleumsskattesystemet og Statens direkte økonomiske engasjement (SDØE). Overskuddet i offentlig forvaltning, målt ved nettofinansinvesteringer, økte om lag 15 milliarder kroner i 3. kvartal, til om lag 208 milliarder kroner. Inntektene spares i Statens pensjonsfond utland.

### Norsk kontekst
Redaksjonens vurdering: Tallene viser hvor ulikt en periode med høye energipriser slår ut i norsk økonomi. Nasjonalinntekten og statens overskudd øker fordi Norge eksporterer olje og gass, mens husholdningenes inntekter i liten grad følger med. For husholdningene er det utviklingen uten aksjeutbytter som sier mest om den løpende økonomien, og den var ifølge SSB flat i kvartalet. Aksjeutbytter er ujevnt fordelt mellom husholdninger og varierer mye fra kvartal til kvartal, slik at samlet inntekt og sparerate kan svinge uten at hverdagsøkonomien endrer seg tilsvarende.

### Konsekvenser
Redaksjonens vurdering: Kvartalstallene bør leses som et øyeblikksbilde. SSB understreker at tallene for disponibel realinntekt så langt i 2026 må tolkes med varsomhet, fordi både de foreløpige verdianslagene og kvartalsfordelingen av aksjeutbyttene er usikre. Byrået vil oppdatere anslagene når tall for 4. kvartal 2026 publiseres.

For lesere som følger norsk økonomi, er det derfor nyttig å skille mellom tre størrelser som ofte blandes sammen: nasjonalinntekten, som påvirkes sterkt av energiprisene, statens overskudd, som settes til side i Statens pensjonsfond utland, og husholdningenes egen inntekt og sparing. Tallene for 3. kvartal viser at disse tre kan utvikle seg i hver sin retning i ett og samme kvartal.

Kilde: Statistisk sentralbyrå (https://www.ssb.no/nasjonalregnskap-og-konjunkturer/nasjonalregnskap/statistikk/nasjonalregnskap-inntekts-og-kapitalregnskapet/artikler/hoye-olje-og-gasspriser-trakk-opp-bni)

# SEO-09C – Comparison Integrity & AI Hub Remediation

Fase 1 (Build), ferdigstilt 8. desember 2026. Ingenting i denne mappen kjøres automatisk.
Mappen ligger utenfor migrasjonsmappene med hensikt.

| Fil | Innhold |
|---|---|
| `editorial/*.json` | GATE A: tre komplette redaksjonelle forslag. Ikke skrevet til databasen. |
| `sql/gate-b-forward.sql` | GATE B: entity-reparasjon for tre rader. Ikke kjørt. |
| `sql/gate-b-rollback.sql` | GATE B: betinget tilbakerulling. Ikke kjørt. |
| `scripts/cluster-comparisons.test.ts` | T01–T12 og kontroll av forslagene. |
| `scripts/seo-09c-sql.test.ts` | T13–T17 i isolert PostgreSQL. |

## Baseline, målt 8. desember 2026 kl. 18:05 UTC

- Arbeidsgren `main`, HEAD `4ac32ec56a85bbb6e01db4b128b752cd6e7304b9`. Avviket fra `9b96e86` er fire automatiske commits som bare berører planfilen `.lovable/plan.md`.
- `release/pipeline-02-2` = `880c775385fd706b5fb1d12d72911e3791048487`.
- Publisert deploy `psr2.715e338c-a83e-4480-a9cd-0e5c2bfca4ab`.
- Artikler 4 483 / 4 477 publiserte / 6 kladder. 8 publiserte sammenligninger, 16 av 16 referanser NULL.
- 0 `editorial_*`-tabeller, journaler 15 og 31 rader, cron-jobb 6 sender `{"fetch_only":true}`.
- `comparison_pages`: trigger `trg_comparison_updated` (`touch_updated_at`, setter `updated_at = now()`), fremmednøkler `ON DELETE SET NULL`, unik slug, policyer «public read» (`published = true`) og «service write» (`service_role`).

## GATE A – redaksjonelle forslag

Hvert forslag inneholder `title`, `summary`, `content`, `meta_title`, `meta_description`, `faq_json`, `pros_cons_json` og `schema_json`. `schema_json` er FAQPage bygget fra samme `faq_json`. Slug, tittel og canonical er uendret.

Visningen (`ArticleContent`) tolker ikke markdown-lenker. Kildene står derfor som ren tekst i en egen «Kilder»-seksjon, uten `[tekst](url)`.

`meta_title` for `openai-vs-anthropic` er 63 tegn, altså litt over den vanlige grensen på 60.

### Kildeevidens (kontrollert 8. desember 2026)

| Påstand | Kilde | Periode |
|---|---|---|
| Nvidia: omsetning 115,8 mrd. USD, datasentre 107,6 mrd. USD (+110 %), Vera Rubin NVL72 leveres | https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027 | Kvartal avsluttet 25.10.2026 |
| Nvidia: segmentet Graphics 9,8 mrd. USD | https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27pr.htm | Samme kvartal |
| Vera Rubin: i full produksjon, 72 Rubin-GPU-er og 36 Vera-CPU-er, NVLink, InfiniBand, Spectrum-X, påstand mot Blackwell | https://www.nvidia.com/en-us/data-center/technologies/rubin/ | Lest 08.12.2026 |
| CUDA Toolkit og CUDA-X | https://developer.nvidia.com/cuda-toolkit og https://www.nvidia.com/en-us/technologies/cuda-x/ | Lest 08.12.2026 |
| AMD: omsetning 13,4 mrd. USD, datasentre 8,5 mrd. USD (+97 %), Client and Gaming 3,7 mrd. USD (−8 %), MI450 lansert | https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results | 3. kvartal 2026 |
| AMD: strategiske samarbeid | https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000188/attachments/AMD_Q3_2026_Earnings_Slides_FINAL.pdf | 3. kvartal 2026 |
| AMD: MI400, Helios (72 GPU-er, «Venice», åpne standarder), ROCm og HIP | https://www.amd.com/en/products/accelerators/instinct/mi400.html, https://www.amd.com/en/products/rackscale-solutions/helios.html, https://www.amd.com/en/products/software/rocm.html | Lest 08.12.2026 |
| Oljefondet: Nvidia 612 mrd. kr (nr. 1), AMD 122 mrd. kr (nr. 15) | https://www.nbim.no/no/ | Per 30.06.2026 |
| ChatGPT: GPT-6-familien, GPT-6.2, GPT-5.6 Luna for Free og Go | https://help.openai.com/en/articles/20001354-gpt-6-and-other-models-in-chatgpt | Lest 08.12.2026 |
| ChatGPT: funksjoner og kontekstvindu per abonnement (256K / 400K) | https://chatgpt.com/pricing/ | Lest 08.12.2026 |
| OpenAI: trening på forbruker- og bedriftsdata | https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance og https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt | Lest 08.12.2026 |
| Claude: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5, 1M tokens | https://platform.claude.com/docs/en/models/overview | Lest 08.12.2026 |
| Claude: rullerende kontekst i chat-grensesnitt | https://platform.claude.com/docs/en/build-with-claude/context-windows | Lest 08.12.2026 |
| Anthropic: trening på forbruker- og kommersielle data | https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training og https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training | Lest 08.12.2026 |
| OpenAI: Foundation kontrollerer OpenAI Group PBC | https://openai.com/our-structure/ | Kunngjort 28.10.2025 |
| Microsoft: ca. 27 %, ca. 135 mrd. USD, rettigheter til 2032, Azure-enerett på API | https://openai.com/index/next-chapter-of-microsoft-openai-partnership/ | Per 28.10.2025 |
| Anthropic: 30 mrd. USD til 380 mrd. USD, tre skyplattformer, maskinvare | https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation | 12.02.2026 |
| Anthropic: 65 mrd. USD til 965 mrd. USD, inntektstakt over 47 mrd. USD, 5 mrd. USD fra Amazon | https://www.anthropic.com/news/series-h | 28.05.2026 |

### Fjernet eller merket UNVERIFIED

- Markedsandel 80–90 % for Nvidia: ingen primærkilde. Fjernet.
- Pris, ytelse og energieffektivitet: bare selskapenes egne påstander. Omtalt som påstander, ingen rangering.
- Oljefondets eierandel i prosent: ikke oppgitt i kilden. Bare markedsverdi er brukt.
- NTNU, Sigma2 og norske datasentre: ingen kilde. Fjernet.
- Spillteknologier (DLSS, strålesporing, VRAM): ikke kontrollert. Fjernet.
- Norsk språkkvalitet og «forsprang i det norske bedriftsmarkedet»: ingen kilde. Erstattet med en åpen opplysning om at dette ikke er dokumentert.
- OpenAIs API-dokumentasjon (kontekstvindu og priser): krever innlogging. UNVERIFIED og ikke oppgitt.
- Anthropics selskapsform og grunnleggerhistorie: ikke kontrollert mot primærkilde. Utelatt.
- Microsofts eierandel i OpenAI etter 28.10.2025: UNVERIFIED. Datert i teksten.
- Hvor data lagres og behandles (EU/EØS): UNVERIFIED. Teksten viser til avtalen med leverandøren.
- Hvilke Claude-modeller som følger hvilke forbrukerabonnement: ikke kontrollert. Utelatt.

## GATE B – entity-reparasjon

Endrer bare `entity_a_id` og `entity_b_id` på tre rader (fem referanser). AMD forblir NULL.

Preconditions som SQL-en selv kontrollerer: fem entiteter med navn og type (P1), fire AI-seeds (P2), radlås i stabil rekkefølge (P3), id, slug, publisert og innholdsbaseline (P4/P5), alle tre rader i opprinnelig tilstand eller alle tre i sluttilstand (P6/P7), ingen AMD-entitet (P8).

Postconditions før COMMIT: tre rader i eksakt sluttilstand, fem referanser, AMD NULL, innhold og publiseringsstatus uendret, øvrige sammenligninger uendret, antall entiteter uendret.

Innholdsbaseline er md5 av `title, content, summary, meta_title, meta_description, faq_json, pros_cons_json, schema_json, entity_a, entity_b, published`. Verdiene i SQL-filene er beregnet fra forslagene i `editorial/`, altså tilstanden **etter** en godkjent GATE A-oppdatering:

- `chatgpt-vs-claude` = `b2758bf30ca3847e3a487fdbeaffd400`
- `nvidia-vs-amd` = `c6384462886afd1cca06b977836bbd00`
- `openai-vs-anthropic` = `4de5cab0fbce4c62d29aa22ea4556cfc`

Mot dagens produksjonsinnhold vil SQL-en derfor avbryte på P4/P5. Det er tilsiktet. Hvis teksten endres ved godkjenning, må verdiene beregnes på nytt (`SEO09C_PRINT_HASHES=1`, se testfilen) og begge SQL-filene oppdateres.

Rollback: `sql/gate-b-rollback.sql` setter de fem referansene tilbake til NULL, og bare hvis radene fortsatt er i eksakt sluttilstand med godkjent innhold. Begrensning: `touch_updated_at()` setter `updated_at = now()`, så de opprinnelige tidsstemplene kan ikke gjenopprettes. Triggeren deaktiveres ikke.

Utførelsesmekanisme: **UNVERIFIED**. Sandkassens `psql`-rolle har bare lesetilgang til tabellen, og det er ikke dokumentert at dataverktøyet kjører hele transaksjonsblokken på én forbindelse. Etter planen er GATE B derfor NO-GO for produksjon til dette er avklart.

## GATE C – FAQ på /ai

Én linje endret i `src/config/clusters.ts`. Synlig FAQ (`ClusterPage.tsx`) og FAQPage JSON-LD (`routeMetadata.ts`) leser samme liste.

Primærkilder:

- https://www.efta.int/eea-lex/32024r1689 (lest 08.12.2026: «under scrutiny for incorporation into the EEA Agreement»)
- https://eur-lex.europa.eu/eli/reg/2024/1689 (artikkel 2; oppgitt som kontrollert i godkjent plan, siden kunne ikke hentes maskinelt i denne runden)
- https://nkom.no/ki/regulering/hvem-handhever
- https://nkom.no/ki/regulering/generell-informasjon
- https://www.datatilsynet.no/personvern-pa-ulike-omrader/kunstig-intelligens-og-personvern/
- https://www.regjeringen.no/no/sub/eos-notatbasen/notatene/2026/nov/gjennomforingsforordning-om-narmere-regler-for-kommisjonens-behandling-av-visse-saker-etter-ki-forordningen/id3192878/
- https://www.regjeringen.no/no/aktuelt/regjeringen-sender-forenklinger-i-ki-forordningen-pa-horing/id3187283/ (30.10.2026)

Svaret er datert 8. desember 2026 og må kontrolleres på nytt hvis rettsstatus endres.

## GATE D – HOLD

`generate-comparisons` skriver fortsatt ikke `entity_a_id` og `entity_b_id`. Ikke endret, ikke deployet, ikke kjørt. Kontrakten for en senere retting står i godkjent plan.

## Kjøre testene

```
bun test scripts/cluster-comparisons.test.ts
SEO09C_PG_BIN=<mappe med initdb, pg_ctl og psql> bun test scripts/seo-09c-sql.test.ts
```

Uten `SEO09C_PG_BIN` hoppes SQL-testene over, og T13–T17 regnes da som UNVERIFIED.

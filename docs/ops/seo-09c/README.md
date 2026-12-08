# SEO-09C – Comparison Integrity & AI Hub Remediation

Fase 1 (Build) ble ferdigstilt 8. desember 2026 i commit `4456a6690c43055c55518e3599ff6ef593909953`.
SEO-09C.1 (målrettet retting etter gjennomgang) er gjort samme dag. Ingenting i denne mappen kjøres automatisk.
Mappen ligger utenfor migrasjonsmappene med hensikt.

| Fil | Innhold |
|---|---|
| `editorial/*.json` | GATE A: tre reviderte redaksjonelle forslag. Ikke godkjent, ikke skrevet til databasen. |
| `sql/gate-b-forward.sql` | GATE B: entity-reparasjon for tre rader. Ikke kjørt. |
| `sql/gate-b-rollback.sql` | GATE B: betinget tilbakerulling som krever postoperativ baseline. Ikke kjørt. |
| `scripts/cluster-comparisons.test.ts` | T01–T12 og kontroll av forslagene. |
| `scripts/seo-09c-sql.test.ts` | Statiske kontroller av SQL-filene og T13–T21 i isolert PostgreSQL. |

## Baseline, målt 8. desember 2026

- Arbeidsgren `main`. Fase 1 = `4456a66`. Opprinnelig baseline for SEO-09C = `9b96e869e2deaf1d63a11fc1624d773d13388274`.
- `release/pipeline-02-2` = `880c775385fd706b5fb1d12d72911e3791048487`.
- Publisert deploy `psr2.715e338c-a83e-4480-a9cd-0e5c2bfca4ab`.
- Artikler 4 483 / 4 477 publiserte / 6 kladder. 8 publiserte sammenligninger, 16 av 16 referanser NULL.
- `comparison_pages` har kolonnene `id, slug, title, entity_a, entity_b, entity_a_id, entity_b_id, content, summary, pros_cons_json, faq_json, schema_json, meta_title, meta_description, published, created_at, updated_at, embedded_at, embedding`. Trigger `trg_comparison_updated` (`touch_updated_at`, setter `updated_at = now()`), fremmednøkler `ON DELETE SET NULL`, unik slug.

## GATE A – redaksjonelle forslag (revidert i SEO-09C.1)

Hvert forslag inneholder `title`, `summary`, `content`, `meta_title`, `meta_description`, `faq_json`, `pros_cons_json` og `schema_json`. `schema_json` er FAQPage bygget fra samme `faq_json`. Slug, tittel og canonical er uendret. Alle `meta_title` er på høyst 60 tegn (56, 55 og 53).

### Rettet i SEO-09C.1

**OpenAI vs Anthropic**
- Azure-enerett er fjernet fra content, summary, FAQ, fordeler/ulemper, schema og konklusjon. Ny tekst bygger på avtaleendringen 27. april 2026: Microsoft er primær skypartner, lisensen til 2032 er ikke lenger eksklusiv, og OpenAI kan tilby produktene gjennom alle skyleverandører. Amazon bekrefter GPT-6 Astra i Amazon Bedrock fra 8. september 2026.
- Anthropic, PBC: børsnotert på Nasdaq Global Select Market 19. november 2026, ticker ANT, kurs 83 dollar. Bruttoproveny fra børsnoteringen ca. 93,5 mrd. dollar, hvorav ca. 91,6 mrd. dollar til selskapet (1 103 351 354 aksjer) og resten til selgende aksjonærer (23 648 646 aksjer). Rettet emisjon ca. 26,0 mrd. dollar (313 253 007 N-aksjer). Samlet ca. 119,5 mrd. dollar.
- Verdsettelsene fra februar og mai 2026 er tatt ut. Teksten sier at de er historiske og oppgir ingen markedsverdi.
- Regnskapstall: Anthropic sendte inn S-1 26. oktober 2026. Sidene for kvartalsresultater og SEC-dokumenter på investor.anthropic.com ga ikke lesbart innhold ved maskinell henting, og prospektet er ikke gjennomgått. Regnskapstall er derfor **UNVERIFIED** og ikke gjengitt. Teksten sier dette åpent.
- OpenAI API-dokumentasjonen er offentlig på developers.openai.com. Påstanden om at den krever innlogging var feil og er fjernet. Modellkatalogen og kontekstvindu for GPT-6.2 Astra (1 050 000 tokens) er nå med.

**Nvidia vs AMD**
- Oljefondet: 612 010 222 138 kroner og 1,28 prosent i Nvidia, 122 277 654 784 kroner og 1,30 prosent i AMD, per 30. juni 2026. Tallene er lest fra beholdningsrapporten (CSV) som lastes ned fra https://www.nbim.no/no/beholdningene/. Den tidligere påstanden her om at prosentvise eierandeler ikke er tilgjengelige, var feil.
- Egen seksjon skiller mellom rapporterte regnskapstall, selskapenes egne ytelsespåstander og uavhengige benchmarkresultater (ingen kontrollert, ingen gjengitt).
- Generaliseringen om hvordan norske virksomheter kjøper slik maskinvare er fjernet.

**ChatGPT vs Claude**
- Databruk er delt i seks avsnitt: ChatGPT for enkeltpersoner, ChatGPT Business/Enterprise/Edu, OpenAI API, Claude for forbrukere, Claude for Work og Anthropic API, og bedriftsavtaler.
- Ordinær modelltrening er skilt fra sikkerhetsbruk: OpenAIs logger for misbruksovervåking (inntil 30 dager) og trening av sikkerhetsklassifikatorer for et begrenset utvalg API-kunder, og Anthropics bruk av samtaler flagget for sikkerhetsgjennomgang.
- «Slått på som standard» er fjernet for forbrukerkontoer. Kilden sier at innhold kan brukes og at brukeren kan velge det bort. Teksten sier at kildene ikke beskriver regionale forskjeller.

### Kildeevidens (kontrollert 8. desember 2026)

| Påstand | Kilde | Periode |
|---|---|---|
| Microsoft primær skypartner, ikke-eksklusiv lisens til 2032, alle skyleverandører, inntektsandel til 2030, stor aksjonær | https://openai.com/index/next-phase-of-microsoft-partnership/ og https://blogs.microsoft.com/blog/2026/04/27/the-next-phase-of-the-microsoft-openai-partnership/ | 27.04.2026 |
| GPT-6 Astra allment tilgjengelig i Amazon Bedrock | https://www.aboutamazon.com/news/aws/bedrock-openai-models | Oppdatert 08.09.2026 |
| Microsoft ca. 27 %, ca. 135 mrd. USD (historisk) | https://openai.com/index/next-chapter-of-microsoft-openai-partnership/ | Per 28.10.2025 |
| OpenAI Foundation kontrollerer OpenAI Group PBC | https://openai.com/our-structure/ | Kunngjort 28.10.2025 |
| Anthropic, PBC: kurs 83 USD, 980 000 000 aksjer, Nasdaq «ANT» fra 19.11.2026 | https://www.anthropic.com/news/anthropic-prices-initial-public-offering | 18.11.2026 |
| Anthropic: 1 127 000 000 aksjer, ca. 93,5 mrd. USD brutto, ca. 91,6 mrd. USD til selskapet, rettet emisjon ca. 26,0 mrd. USD, samlet ca. 119,5 mrd. USD | https://www.anthropic.com/news/ipo-close | 20.11.2026 |
| Anthropic: S-1 sendt inn 26.10.2026, nyhetsoversikt | https://investor.anthropic.com/ | Lest 08.12.2026 |
| Anthropic: 30 mrd. USD (februar) og 65 mrd. USD (mai), inntektstakt over 47 mrd. USD, tre skyplattformer | https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation og https://www.anthropic.com/news/series-h | 12.02.2026 og 28.05.2026 |
| OpenAI API: fremhevede modeller, GPT-6.2 Astra 1 050 000 tokens | https://developers.openai.com/api/docs/models | Lest 08.12.2026 |
| OpenAI API: ikke trening uten opt-in, misbrukslogger inntil 30 dager, Zero Data Retention | https://developers.openai.com/api/docs/guides/your-data | Lest 08.12.2026 |
| OpenAI: enkeltpersoner (Free, Plus, Pro), bedriftsprodukter, sikkerhetsklassifikatorer, tilbakemelding | https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance | Lest 08.12.2026 |
| ChatGPT: GPT-6-familien, GPT-6.2, GPT-5.6 Luna for Free og Go | https://help.openai.com/en/articles/20001354-gpt-6-and-other-models-in-chatgpt | Lest 08.12.2026 |
| ChatGPT: funksjoner og kontekstvindu per abonnement (256K / 400K) | https://chatgpt.com/pricing/ | Lest i fase 1, ikke hentet på nytt |
| Claude: forbrukerkontoer, sikkerhetsgjennomgang, inkognito, tilbakemelding i inntil fem år | https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training | Datert 16.03.2026 |
| Claude: kommersielle produkter, tilbakemelding, Team/Enterprise kan slå av | https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training | Datert 18.08.2026 |
| Claude: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5, 1M tokens, ID-er for Bedrock, Google Cloud og Foundry | https://platform.claude.com/docs/en/models/overview | Lest 08.12.2026 |
| Nvidia: omsetning 115,8 mrd. USD, datasentre 107,6 mrd. USD | https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027 | Kvartal avsluttet 25.10.2026, lest i fase 1 |
| AMD: omsetning 13,4 mrd. USD, datasentre 8,5 mrd. USD | https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results | 3. kvartal 2026, lest i fase 1 |
| Oljefondet: markedsverdi og eierandel i Nvidia og AMD, rangering 1 og 15 | https://www.nbim.no/no/beholdningene/ | Per 30.06.2026 |

Øvrige produktkilder for Nvidia og AMD (Vera Rubin, CUDA, MI400, Helios, ROCm, SEC-kommentar, kvartalspresentasjon) er uendret fra fase 1 og står med full adresse i forslaget.

### Fortsatt UNVERIFIED eller utelatt

- Anthropics regnskapstall fra prospekt og investorrapportering (se over).
- Microsofts eierandel i OpenAI etter 28.10.2025. Kunngjøringen fra april 2026 sier bare «major shareholder».
- OpenAI-modeller hos andre skyleverandører enn Azure og AWS.
- Uavhengige benchmarkresultater for Nvidia og AMD, og for modellkvalitet.
- Hvor data lagres og behandles (EU/EØS), og regionale forskjeller i innstillinger.
- Norsk språkkvalitet og markedsposisjon i Norge.

### Kildelenker i visningen

Alle tre forslag har nå komplette HTTPS-adresser i seksjonen «Kilder». Visningen (`src/components/ArticleContent.tsx`, brukt av `ComparePage.tsx`) lager ikke lenker av verken markdown-lenker eller rene adresser, så kildene vises som lesbar tekst og er ikke klikkbare. Det er ikke endret i denne fasen: ingen `dangerouslySetInnerHTML`, ingen ny markdown-motor og ingen rendererendring.

**Egen forbedringsoppgave (ikke startet):** trygg, avgrenset gjenkjenning av `https://`-adresser i kildelister, gjengitt som vanlige lenkeelementer med `rel="noopener noreferrer nofollow"`, med egne tester. Krever egen godkjenning.

## GATE B – entity-reparasjon (revidert i SEO-09C.1)

Endrer bare `entity_a_id` og `entity_b_id` på tre rader (fem referanser). AMD forblir NULL.

### Serialisering

Begge SQL-filene bruker nøyaktig de samme to uttrykkene. En statisk test sammenligner dem tegn for tegn.

- **Innholdshash `h`:** SHA-256 av et eksplisitt JSONB-objekt med navngitte felt: `title, content, summary, meta_title, meta_description, faq_json, pros_cons_json, schema_json, entity_a, entity_b, published`. NULL blir JSON-null og hver verdi er bundet til feltnavnet, så NULL, tom tekst og nabofelt kan ikke forveksles (test T21). Den tidligere `md5(concat_ws(...))` er fjernet.
- **Radtoken `post`:** SHA-256 av `to_jsonb(rad)`, altså alle kolonner med navn, også `entity_a_id`, `entity_b_id`, `created_at`, `updated_at`, `embedded_at` og `embedding`.
- Transaksjonen kjører med `TimeZone = UTC`, slik at tidsstempler serialiseres likt uansett forbindelse.

### Regenererte innholdshasher

Beregnet fra de reviderte forslagene i `editorial/`, altså tilstanden **etter** en godkjent GATE A-oppdatering:

- `chatgpt-vs-claude` = `978a490dcc2d2df4ef3dcd20a885d451c9e26b907524d2a253d6ad2282b69e8f`
- `nvidia-vs-amd` = `486b47e8083a0cdcb38d061a8ac34a8a23cff74cb471687b2732bc2d26577976`
- `openai-vs-anthropic` = `37710c6137e364fe0f6f2551d83ec875de36482acf81392142c285264ebbe82c`

Mot dagens produksjonsinnhold avbryter SQL-en derfor på P4/P5. Det er tilsiktet. Hvis teksten endres ved godkjenning, må verdiene beregnes på nytt (`SEO09C_PRINT_HASHES=1`, se testfilen) og begge SQL-filene oppdateres. En test feiler hvis filene og forslagene ikke stemmer overens.

### Forward

Preconditions: fem entiteter med navn og type (P1), fire AI-seeds (P2), radlås i stabil rekkefølge (P3), id, slug, publisert og innholdshash (P4/P5), alle tre rader i opprinnelig tilstand eller alle tre i sluttilstand (P6/P7), ingen AMD-entitet (P8). Postconditions før COMMIT som i fase 1.

Nytt: forward skriver ut den eksakte postoperative tilstanden for hver av de tre radene, både som NOTICE og som resultatsett inne i transaksjonen:

```
SEO09C_POSTOP <slug> <radtoken> <updated_at i UTC>
```

Disse tre linjene må tas vare på. De kan ikke beregnes på forhånd, fordi `updated_at` settes av triggeren i det øyeblikket oppdateringen skjer. En gjentatt kjøring endrer ingenting og skriver ut de samme linjene.

### Rollback

- Filen inneholder tre plassholdere, `POSTOP_TOKEN_REQUIRED_<slug>`. De må erstattes med radtokenene fra forward-kjøringen. Med en plassholder igjen avbryter rollback uten å skrive noe (T18).
- Rollback kjører bare hvis hver av de tre radene er nøyaktig lik den postoperative tilstanden: samme innhold, samme referanser og samme `updated_at`.
- Enhver senere endring avbryter: endret innhold (T17), en oppdatering som bare flytter `updated_at` (T19), eller et felt utenfor innholdshashen som `embedded_at` (T20).
- Triggeren deaktiveres ikke, og transaksjon og timeouts er de samme som i forward. Begrensning: de opprinnelige `updated_at`-verdiene kan ikke gjenopprettes.

### Utførelsesmekanisme

**UNVERIFIED, uendret.** Sandkassens `psql`-rolle har bare lesetilgang til tabellen, og det er ikke dokumentert at dataverktøyet kjører hele transaksjonsblokken på én forbindelse eller returnerer NOTICE og resultatsett fra den. GATE B er **NO-GO** for produksjon til dette er dokumentert.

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

## Tester

```
bun test scripts/cluster-comparisons.test.ts
SEO09C_PG_BIN=<mappe med initdb, pg_ctl og psql> bun test scripts/seo-09c-sql.test.ts
```

- Uten `SEO09C_PG_BIN` kjøres de to statiske SQL-testene, mens de ti databasetestene (hashkontroll og T13–T21) hoppes over og regnes som UNVERIFIED.
- Ingen test kobler til prosjektets database. Databasetestene starter en egen, midlertidig PostgreSQL i en midlertidig mappe.

### Hva som kjøres i CI

- `.github/workflows/ci.yml` (push og pull request mot `main`): typekontroll (`tsc -p tsconfig.app.json --noEmit` og `tsc -p tsconfig.node.json --noEmit`), lint (rådgivende) og build. **Ingen `bun test`.**
- `.github/workflows/seo-http-audit.yml` (push til `main`, tidsplan, manuelt): HTTP-revisjonen mot produksjon.
- `bun test` kjøres bare i arbeidsflytene for `diagnostics/final-ssr-readiness` og `feat/tanstack-migration`, ikke for `main`.
- SEO-09C-testene kjøres altså ikke automatisk i CI på `main`. Ingen arbeidsflyt setter `SEO09C_PG_BIN`.

### De to feilende testene i full pakke

Begge feilet også på opprinnelig baseline `9b96e86`, kjørt fra rene kopier (`git archive`) med samme avhengigheter og miljø. De er ikke regresjoner fra SEO-09C.

| Test | Fil | `9b96e86` | `4456a66` | Årsak |
|---|---|---|---|---|
| «real Git revision check rejects a dirty tracked tree» | `scripts/full-sitemap-checkpoint.test.mjs` | feiler | feiler | Testen oppretter et eget Git-arkiv, som sandkassen ikke tillater |
| «existing admin can still read RSS configuration» | `scripts/production-access.test.ts` | feiler | feiler | Krever innlogget administratorøkt mot produksjon |

Ingen eksisterende test er endret eller svekket for å oppnå PASS.

## SEO-09C.2 – produksjonsklargjøring (8. desember 2026)

### GATE A – SQL for innholdsoppdateringen
- `sql/gate-a-forward.sql` og `sql/gate-a-rollback.sql`. Genereres fra de godkjente forslagene (`editorial/<slug>.json`) og fra `editorial/production-baseline.json`, som er produksjonsverdiene for de tre radene lest 8. desember 2026.
- Samme standard som GATE B: radlås, eksakt id/slug/publisert, `pre`-hash (produksjon før) og `h`-hash (godkjent innhold, identisk med GATE B-baselinen), urørte rader kontrolleres, triggeren deaktiveres ikke, idempotent, og rollback krever de tre radtokenene fra forward (`SEO09C_A_POSTOP`).
- Skriver bare `title, content, summary, meta_title, meta_description, faq_json, pros_cons_json, schema_json`.
- Rekkefølge: GATE A forward → verifisering → GATE B forward. Tilbake: GATE B rollback → GATE A rollback. GATE A nekter å kjøre hvis radene har entity-referanser.
- `pre`-hasher: chatgpt-vs-claude `d662111d…083a16`, nvidia-vs-amd `f1edfedb…0afda9`, openai-vs-anthropic `c256a1c0…681e05`.

### Embeddings
- Alle 8 rader i `comparison_pages` har `embedding IS NULL` og `embedded_at IS NULL` (lest 8. desember 2026). Ingen vektor kan bli utdatert av oppdateringen, og ingen ny embedding trengs for å holde dagens tilstand.
- GATE A krever at begge feltene er NULL på de tre radene og avbryter ellers (A4).
- Følge: sammenligningssidene er ikke med i semantisk duplikatkontroll, verken før eller etter. Å lage embeddings krever AI-kall og er ikke en del av SEO-09C.

### Utførelsesmekanisme (avklart)
- Lovables SQL-editor sender hele skriptet som én forespørsel, men garanterer ikke én transaksjon; `BEGIN`/`COMMIT` kan ikke brukes som atomisk ramme der. Det er ikke dokumentert at `RAISE NOTICE` vises.
- Derfor ligger alle kontroller og den ene `UPDATE`-setningen i én `DO`-setning i hver fil. Én setning er atomisk i seg selv, og timeoutene settes også inne i blokken. Dette gjelder alle fire filer.
- Radtokenene hentes med den avsluttende `SELECT`-setningen, som bare leser og kan kjøres alene når som helst etterpå. Den er ikke avhengig av NOTICE.
- Migrasjonsverktøyet brukes ikke: det avviser `BEGIN`/`COMMIT`, og dette er ikke en migrasjon.

### Produksjon mot main
- Publisert commit `7dc9e82`. Forskjell i det som bygges inn i nettstedet: `src/config/clusters.ts` (FAQ-svaret på `/ai`, én linje), `src/integrations/supabase/previewAuthStorage.ts` og `types.ts` (automatiske plattformfiler).
- Resten er dokumenter, tester og at PIPELINE-02.2-filene under `supabase/` ikke finnes på `main`.

### Tester
- `scripts/seo-09c-sql.test.ts`: to statiske GATE A-tester og A1–A3 mot isolert PostgreSQL (forward, idempotens, kjeding til GATE B, avbrudd ved avvik/embedding/referanser, rollback med og uten radtoken).

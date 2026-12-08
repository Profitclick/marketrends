# SEO-09C – Comparison Integrity & AI Hub Remediation

Målt 8. desember 2026, 17:20–17:22 UTC. Kun lesing. Ingenting er endret, og PIPELINE-02.2 forblir NO-GO.

## 1. Baseline

| Forutsetning | Status | Måling |
|---|---|---|
| Utviklingsgren main | PASS | Arbeidskopien står på `9b96e869e2deaf1d63a11fc1624d773d13388274`, lik `main` i Lovables speiling. Arbeidstreet er rent |
| Release-gren urørt | PASS | `release/pipeline-02-2` = `880c775385fd706b5fb1d12d72911e3791048487` |
| Publisert versjon | PASS | Deploy `psr2.715e338c-a83e-4480-a9cd-0e5c2bfca4ab`, HTTP 200. Samme deploy som ved OPS-06C, der den ble knyttet til `7dc9e82` |
| Artikler | PASS | 4 483 totalt, 4 477 publiserte, 6 kladder |
| Sammenligninger | PASS | 8 rader, alle publiserte |
| Entity-referanser | PASS | 16 av 16 er NULL |
| De fem UUID-ene | PASS | ChatGPT (product), Claude (product), Nvidia (company), OpenAI (company), Anthropic (company). Navn og type stemmer |
| AMD | PASS | Ingen entitet med navn eller alias AMD. Forblir NULL |
| PIPELINE-02.2 | PASS | 0 `editorial_*`-tabeller |
| GitHub main direkte | UNVERIFIED | Jeg leser Lovables speiling, ikke github.com |

Avvik å merke seg: Claude er ikke blant AI-klyngens sju entity-seeds. Det endrer ikke resultatet, fordi ChatGPT, Nvidia, OpenAI og Anthropic er sterke seeds. Alle tre sammenligningene treffer dermed dagens filter, uten duplikater.

## 2. GATE A – Redaksjonell kvalitet og kildeevidens

Status: FAIL i dag. Alle erstatningsfakta er UNVERIFIED til kildene er sjekket.

Påstander som må kontrolleres mot primærkilder før noe skrives om:

- `chatgpt-vs-claude`: «GPT-4o-arkitekturen», «Claude 3.5 Sonnet», «opptil 200 000 tokens», DALL-E og GPT Store, «for 2024» i meta_title, påstanden om at standardversjoner bruker data til trening, og den udokumenterte fordelen på norske referanser.
- `nvidia-vs-amd`: «(2024)» i meta_title, «H100 og den kommende Blackwell», MI300-serien, «80–90 % markedsandel» uten kilde, og Oljefondets eierandeler.
- `openai-vs-anthropic`: GPT-4o, Claude 3.5 Sonnet, 200 000 tokens, eier- og partnerbeskrivelsene (Microsoft, Amazon, Google), skytilgjengelighet, og «forsprang i det norske bedriftsmarkedet» uten kilde.

Fremgangsmåte:

1. Hente gjeldende fakta fra leverandørenes egne sider, kvartals- og årsrapporter og nbim.no.
2. Levere en før/etter-tabell per felt (content, summary, meta_title, meta_description, faq_json, pros_cons_json, schema_json) med kilde og dato for hver endret påstand.
3. Påstander uten primærkilde merkes UNVERIFIED og fjernes eller nøytraliseres. De erstattes ikke med antakelser.
4. Slug, tittelens søkeintensjon og canonical beholdes. faq_json og schema_json holdes like.
5. Teksten skrives for hånd. Ingen generator og ingen AI Gateway-kall.

Leveransen er et tekstforslag til godkjenning. Selve skrivingen til databasen er en egen datakorreksjon etter godkjenning.

## 3. GATE B – Databasekorreksjon

Status: klar til godkjenning. Ikke kjørt.

Preconditions som korreksjonen selv kontrollerer:

- De fem entitetene finnes med forventet navn.
- De tre slugene finnes og er publiserte.
- Hvert av de fem feltene er enten NULL eller allerede lik målverdien. Enhver annen verdi stopper alt.

```sql
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.entities WHERE (id, name) IN (
    ('863a6a5c-79f7-4a2e-bb91-7b16ab21c381','ChatGPT'),
    ('694cb358-bae7-44e8-876a-dc10a1d3de95','Claude'),
    ('bbda4af7-ff76-4b70-8d1f-1d507fc3a136','Nvidia'),
    ('0610fb12-3dac-4830-aa5d-ed83b33b09ae','OpenAI'),
    ('c379eb03-b1d5-40d1-86a7-ab3635b15088','Anthropic'));
  IF n <> 5 THEN RAISE EXCEPTION 'precondition: entities %/5', n; END IF;

  CREATE TEMP TABLE _t(slug text, a uuid, b uuid) ON COMMIT DROP;
  INSERT INTO _t VALUES
    ('chatgpt-vs-claude','863a6a5c-79f7-4a2e-bb91-7b16ab21c381','694cb358-bae7-44e8-876a-dc10a1d3de95'),
    ('nvidia-vs-amd','bbda4af7-ff76-4b70-8d1f-1d507fc3a136',NULL),
    ('openai-vs-anthropic','0610fb12-3dac-4830-aa5d-ed83b33b09ae','c379eb03-b1d5-40d1-86a7-ab3635b15088');

  SELECT count(*) INTO n FROM public.comparison_pages c JOIN _t USING (slug)
   WHERE c.published
     AND (c.entity_a_id IS NULL OR c.entity_a_id = _t.a)
     AND (c.entity_b_id IS NULL OR c.entity_b_id IS NOT DISTINCT FROM _t.b);
  IF n <> 3 THEN RAISE EXCEPTION 'precondition: rows %/3', n; END IF;

  UPDATE public.comparison_pages c SET entity_a_id = _t.a, entity_b_id = _t.b
    FROM _t WHERE c.slug = _t.slug
     AND (c.entity_a_id IS DISTINCT FROM _t.a OR c.entity_b_id IS DISTINCT FROM _t.b);

  SELECT count(*) INTO n FROM public.comparison_pages c JOIN _t USING (slug)
   WHERE c.entity_a_id = _t.a AND c.entity_b_id IS NOT DISTINCT FROM _t.b;
  IF n <> 3 THEN RAISE EXCEPTION 'postcondition: rows %/3', n; END IF;
END $$;
COMMIT;
```

Postconditions som måles etterpå: 3 rader med 5 utfylte referanser, 11 NULL av 16 totalt, de fem andre sammenligningene urørt, artikler 4 483 / 4 477 / 6, 0 `editorial_*`-tabeller.

Idempotens: andre kjøring endrer 0 rader, fordi oppdateringen bare treffer rader som avviker.

`updated_at`: tabellen har triggeren `trg_comparison_updated`. Første kjøring flytter `updated_at` på de tre radene, andre kjøring gjør det ikke. Dagens verdier er `2026-07-03 01:40:05.958521+00` (chatgpt-vs-claude), `2026-11-08 22:48:54.844947+00` (nvidia-vs-amd) og `2026-06-06 18:21:24.337695+00` (openai-vs-anthropic).

Rollback: samme transaksjonsramme med de fem feltene satt tilbake til NULL for de tre slugene. Fremmednøklene er `ON DELETE SET NULL`, så ingenting annet påvirkes. Om triggeren tillater tilbakestilling av `updated_at` er UNVERIFIED og kontrolleres i triggerfunksjonen før kjøring.

UNVERIFIED: om dataverktøyet godtar hele blokken i ett kall. Hvis ikke, brukes én enkelt oppdatering med de samme vilkårene, som er atomisk i seg selv, og timeouts settes i samme setning.

## 4. Klyngearkitekturen

Ingen kodeendring. `loadClusterRouteData()` i `src/lib/routeData.ts` beholdes som den er. Etter GATE B skal `/ai` vise tre sammenligninger i rå HTML fra serveren, med guidene urørt. Ingen graf-rebuild trengs, siden filteret leser seeds og sammenligninger direkte.

Dette blir først synlig i forhåndsvisningen og i produksjon samtidig, fordi begge leser samme database. Ingen publisering trengs for at lenkene skal dukke opp.

## 5. GATE C – FAQ på /ai

Dagens svar i `src/config/clusters.ts`: «Norge følger EUs AI Act gjennom EØS-avtalen, med Datatilsynet og Forbrukertilsynet som sentrale tilsynsorganer.»

Kildestatus per 8. desember 2026:

| Påstand | Status | Kilde |
|---|---|---|
| Forordningen er ikke innlemmet i EØS-avtalen, den er til vurdering hos EØS/EFTA-statene | PASS | EFTA EEA-Lex 32024R1689 |
| I kraft i EU 1. august 2024, med trinnvis anvendelse | PASS | Nkom, regjeringen.no |
| Norsk KI-lov er ikke vedtatt. Målet er å fremme den for Stortinget våren 2027 | PASS | regjeringen.no, 4. august og 30. oktober 2026 |
| EUs endringsforordning (2026/1744) er på ny høring i Norge | PASS | regjeringen.no, EFTA EEA-Lex |
| Nkom er koordinerende markedstilsyn og nasjonalt kontaktpunkt | PASS | Nkom |
| Personvernforordningen gjelder allerede for KI med personopplysninger | PASS | Datatilsynet, 21. mars 2025 |
| Forbrukertilsynet som sentralt tilsynsorgan | UNVERIFIED | Ingen kilde funnet. Fjernes |
| Territorielt virkeområde (artikkel 2) | UNVERIFIED | EUR-Lex er ikke lest direkte ennå. Leses før teksten låses |

Foreslått nytt svar, samme spørsmål:

> Per desember 2026 er EUs KI-forordning (EU) 2024/1689 ikke innlemmet i EØS-avtalen. Ifølge EFTA er den til vurdering hos EØS/EFTA-statene. Forordningen trådte i kraft i EU 1. august 2024 og tas i bruk trinnvis der. Regjeringen arbeider med en norsk KI-lov som skal gjennomføre forordningen, og har som mål å fremme den for Stortinget våren 2027. Nkom er utpekt som koordinerende tilsynsmyndighet. Personvernforordningen gjelder allerede for KI som behandler personopplysninger, med Datatilsynet som tilsyn. Norske virksomheter som tilbyr KI-systemer i EU, kan være omfattet av forordningen der. Kilder: EFTA EEA-Lex, regjeringen.no, Nkom, Datatilsynet.

Siste setning om virkeområdet tas bare med hvis artikkel 2 bekrefter den.

Diff: én linje i `src/config/clusters.ts`. Synlig FAQ (`ClusterPage.tsx`) og FAQPage JSON-LD (`routeMetadata.ts`) leser allerede samme liste, så felles datakilde beholdes. Ingen andre FAQ-er røres.

Dette er en kodeendring og blir først synlig for lesere etter en separat godkjent publisering.

## 6. GATE D – Forebyggende generatorretting (separat)

Funn: upsert i `supabase/functions/generate-comparisons/index.ts` skriver `entity_a` og `entity_b`, men ikke ID-ene.

Minimal retting:

1. En ren hjelpefunksjon som tar navn og kandidatrader og returnerer `match` med UUID, `none` eller `ambiguous`. Treff krever eksakt normalisert navn eller alias.
2. Oppslaget gjenbruker eksisterende `find_entity_by_normalized_name`. Om den også dekker alias er UNVERIFIED og avklares først.
3. `none` gir NULL og logges. `ambiguous` gir NULL og logges for manuell kontroll. Ingen entiteter opprettes.
4. Ved oppdatering av en eksisterende side overskrives aldri en utfylt ID med NULL, og innhold overskrives fortsatt bare med eksplisitt `allow_update`, som i dag.
5. Funksjonen deployes ikke og kjøres ikke uten egen godkjenning.

## 7. Tester

| Test | Hvor |
|---|---|
| NULL-referanser, én seed, to seeds uten duplikat, upublisert rad | Ny `scripts/cluster-comparisons.test.ts` mot `loadClusterRouteData` med stubbet klient. Ingen endring i produksjonskode |
| Manglende og tvetydige treff | Deno-test for hjelpefunksjonen i GATE D |
| Idempotens og atomisk rollback | Kjøres som målinger rundt GATE B: andre kjøring gir 0 endringer, og et bevisst brutt forhåndsvilkår gir 0 endringer |
| Synlig FAQ lik JSON-LD | Ny test som sammenligner `cluster.faq` med FAQPage fra `routeMetadata.ts` |
| Tre lenker i rå HTML på `/ai`, uendret canonical | Rå HTTP mot forhåndsvisning og produksjon, eventuelt som tillegg i `scripts/seo-http-audit.mjs` |
| Artikkelbaseline og PIPELINE-02.2 | Lesespørringer før og etter hver port |

## 8. GATE E – Produksjonsverifisering

Etter GATE B: rå HTML på `https://marketrends.no/ai` har de tre lenkene, canonical er `https://marketrends.no/ai`, de tre sammenligningssidene svarer 200 med egen canonical, og sitemap er uendret i antall.

Etter separat godkjent publisering av GATE C: synlig FAQ og JSON-LD på `/ai` har ny tekst, 404 og 308 virker som før, og deploy-ID er ny og notert sammen med forrige for rollback.

## Rekkefølge

GATE B kan kjøres alene og gir effekt straks. GATE A og C krever tekstgodkjenning. GATE D er uavhengig. Hver port krever egen godkjenning, og ingenting publiseres uten det.

## Valgfrie ideer

- Et eget kildefelt per FAQ i `clusters.ts`, slik at kilder vises som lenker i stedet for i løpende tekst.
- Claude som seed i AI-klyngen. Ikke nødvendig for dette arbeidet.

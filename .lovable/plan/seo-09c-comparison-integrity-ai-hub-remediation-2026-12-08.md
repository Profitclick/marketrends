# SEO-09C – Comparison Integrity & AI Hub Remediation

## 1. Formål og gjennomføringsmandat

Reparer redaksjonell integritet, entity-relasjoner og tematisk navigasjon for eksisterende sammenligningssider i Marketrends.

Behold eksisterende TanStack Start SSR-arkitektur, databasekontrakt, cluster-modell, URL-struktur og canonical-adresser.

Arbeidet er godkjent for Build innenfor omfanget definert nedenfor. Gjennomfør faktisk implementering av godkjente kodeendringer, tester og operasjonelle rettingsartefakter. Ikke returner bare en ny overordnet plan.

Produksjonsdatabaseendringer, Edge Function-deploy og Publish krever fortsatt separat, eksplisitt godkjenning.

PIPELINE-02.2 forblir NO-GO gjennom hele arbeidet.

---

## 2. Baseline og preflight

Verifiser følgende før implementering:


| Kontroll                             | Forventet utgangspunkt                    |
| ------------------------------------ | ----------------------------------------- |
| Aktiv utviklingsgren                 | main                                      |
| Main SHA                             | 9b96e869e2deaf1d63a11fc1624d773d13388274  |
| Publisert commit                     | 7dc9e825322bf66dfc77ee7e3ea666f92f8cebc4  |
| Publisert deployment                 | psr2.715e338c-a83e-4480-a9cd-0e5c2bfca4ab |
| Frosset release-branch               | release/pipeline-02-2                     |
| Release SHA                          | 880c775385fd706b5fb1d12d72911e3791048487  |
| Artikler totalt                      | 4 483                                     |
| Publiserte artikler                  | 4 477                                     |
| Kladder                              | 6                                         |
| Publiserte sammenligninger           | 8                                         |
| Entity-referanser i comparison_pages | 16 av 16 NULL                             |
| Editorial Candidate Registry         | Ikke opprettet                            |
| RSS-cron                             | fetch_only: true                          |


Kontroller arbeidskopi, faktiske SHA-er, databasetilgjengelighet, relevante RLS-policyer, constraints, triggers og eksisterende migrasjonsjournaler.

Dersom SHA har endret seg utelukkende gjennom dokumenterte, automatiske Lovable-planfilcommits, kan arbeidet fortsette etter kontroll av diffen.

Ved andre uventede kode-, database- eller konfigurasjonsavvik: STOPP og rapporter.

Ikke overskriv eksisterende arbeid, omskriv Git-historikk eller bytt gren automatisk.

---

## 3. Verifisert rotårsak

loadClusterRouteData() i src/lib/routeData.ts henter publiserte comparison_pages og filtrerer dem mot entity-seeds fra cluster_seed_nodes.

Eksisterende filter:

```
const comparisons = (
  (comparisonsResult.data || []) as ClusterRouteComparison[]
)
  .filter(
    (item) =>
      entityIds.has(item.entity_a_id || "") ||
      entityIds.has(item.entity_b_id || "")
  )
  .slice(0, 6);
```

Alle åtte publiserte sammenligningssider mangler entity_a_id og entity_b_id.

Dette er en dataintegritetsfeil, ikke en feil i SSR-loaderens filter.

Generatoren i supabase/functions/generate-comparisons/index.ts lagrer entity_a og entity_b som tekst, men fyller ikke ut tilsvarende UUID-referanser.

Behold eksisterende filterlogikk.

Ikke introduser:

- Hardkodede sammenligningslenker.
- Fuzzy matching.
- AI-basert entity-matching.
- Nye cluster-tabeller.
- Parallelle klassifiseringsmekanismer.
- Manuelle cluster-medlemskap.
- Nye entities eller topics.

---

## 4. GATE A – Redaksjonell kvalitet og kildeevidens

### Omfang

Prioriter følgende tre eksisterende sammenligningssider:

- nvidia-vs-amd
- chatgpt-vs-claude
- openai-vs-anthropic

Hent komplett eksisterende innhold og dokumenter baseline for:

- title
- content
- summary
- meta_title
- meta_description
- faq_json
- pros_cons_json
- schema_json
- entity_a
- entity_b
- entity_a_id
- entity_b_id
- published
- updated_at

### Dokumenterte kvalitetsavvik

**Nvidia vs AMD**

- Meta_title inneholder 2024.
- Blackwell omtales som kommende arkitektur.
- H100 og MI300 brukes som dominerende referanseramme uten tilstrekkelig aktualitetskontekst.
- Markedsandel på 80–90 prosent mangler dokumentasjon.
- Påstander om pris, ytelse og energieffektivitet mangler sammenlignbart målegrunnlag.
- Oljefondets eierandeler mangler datert kilde.
- Gaming-FAQ viser eksplisitt til 2024.

**ChatGPT vs Claude**

- Utdaterte modellreferanser, herunder GPT-4o og Claude 3.5 Sonnet.
- Kontekstvindu, produktfunksjoner og abonnement må kontrolleres.
- Påstander om bruk av kundedata til trening må skilles mellom produkt, abonnement og gjeldende vilkår.
- Udokumenterte påstander om norsk språkkompetanse.
- Meta_title inneholder 2024.

**OpenAI vs Anthropic**

- Utdaterte modellreferanser.
- Eierforhold, investeringer og strategiske samarbeid må kontrolleres.
- Skytilgjengelighet og kommersielle produktvilkår må verifiseres.
- Udokumenterte påstander om markedsposisjon i Norge.

### Redaksjonelle krav

Bruk dokumenterbare primærkilder fra blant annet:

- NVIDIA og AMD.
- OpenAI og Anthropic.
- Offisiell produkt- og API-dokumentasjon.
- Selskapenes investorrelasjoner og regnskapsrapporter.
- SEC EDGAR der relevant.
- Norges Bank Investment Management for Oljefondets eierandeler.
- Offentlige myndigheter der regulatoriske forhold omtales.

For hver vesentlig påstand skal kilde, URL, kontrolltidspunkt og eventuell rapporteringsperiode dokumenteres.

Ikke generer, estimer eller konstruer markedsandeler, priser, benchmarkresultater, eierandeler eller andre faktiske tall.

Påstander som ikke kan verifiseres, skal fjernes, avgrenses eller markeres UNVERIFIED.

Ikke erstatt 2024 med 2026 uten reell faglig oppdatering.

### Metadata

Behold eksisterende slugs og canonical-adresser.

Foreslåtte tidløse metatitler:

- Nvidia vs AMD: AI-brikker, teknologi og markedsposisjon
- ChatGPT vs Claude: Funksjoner, sikkerhet og bruksområder
- OpenAI vs Anthropic: Teknologi, strategi og forretningsmodeller

Titlene kan justeres dersom det faglig kvalitetssikrede innholdet tilsier det.

Ingen automatiske metadataendringer basert på svake GSC-signaler.

### Innholdsleveranse

Utarbeid komplette, publiseringsklare erstatningsforslag for de tre sidene.

Behold eksisterende innholdsformat og databasekontrakt.

Inkluder relevante primærkilder i selve innholdet, og kontroller at dagens renderer håndterer kildehenvisningene korrekt.

FAQ-innhold og strukturert FAQ-data skal være konsistente. Dersom schema_json inneholder FAQPage, skal det genereres deterministisk fra samme godkjente faq_json. Ikke overskriv eventuell annen gyldig strukturert data uten dokumentert behov.

Lagre forslagene som separate, ikke-eksekverbare redaksjonelle oppdateringsartefakter.

Ingen produksjonsdatabaseendringer i Build-fasen.

### Akseptansekriterier

GATE A kan først få PASS når:

- Alle tre komplette innholdsforslag foreligger.
- Vesentlige fakta er kildeverifisert.
- Utdaterte påstander er fjernet eller korrigert.
- Metadata samsvarer med innholdet.
- FAQ og schema er konsistente.
- Redaksjonell godkjenning foreligger.
- Godkjent innhold er oppdatert i produksjon gjennom en separat godkjent operasjon og verifisert.

Skill mellom ferdigstilt innholdsforslag og faktisk gjennomført innholdsoppdatering.

GATE B skal ikke gjennomføres i produksjon før GATE A har PASS.

---

## 5. GATE B – Deterministisk entity-reparasjon

### Autoritativ mapping


| Slug                | Entity A                             | Entity B                             |
| ------------------- | ------------------------------------ | ------------------------------------ |
| chatgpt-vs-claude   | 863a6a5c-79f7-4a2e-bb91-7b16ab21c381 | 694cb358-bae7-44e8-876a-dc10a1d3de95 |
| nvidia-vs-amd       | bbda4af7-ff76-4b70-8d1f-1d507fc3a136 | NULL                                 |
| openai-vs-anthropic | 0610fb12-3dac-4830-aa5d-ed83b33b09ae | c379eb03-b1d5-40d1-86a7-ab3635b15088 |


Forventede entity-navn og typer:


| Entity    | Type    |
| --------- | ------- |
| ChatGPT   | product |
| Claude    | product |
| Nvidia    | company |
| OpenAI    | company |
| Anthropic | company |


Claude er ikke registrert som AI-seed. ChatGPT er AI-seed, slik at sammenligningen likevel kvalifiserer.

AMD mangler eksisterende entitet og skal forbli NULL.

Ingen nye entity-noder skal opprettes.

### Databasekontrakt

Behold eksisterende:

- Nullable UUID-felter.
- Foreign keys til [entities.id](http://entities.id).
- ON DELETE SET NULL.
- Unik slug.
- RLS-policyer.
- Eksisterende updated_at-trigger.

Ingen DDL eller migrasjoner er nødvendige.

### Implementeringskrav

Utarbeid eksakt fremoverrettet SQL og separat rollback-SQL som operasjonelle artefakter.

Ikke plasser SQL-filene i en migrasjonsmappe eller en katalog som automatisk kjøres av produksjonsdeploy.

SQL skal være atomisk, avgrenset og idempotent.

Bruk:

```
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

-- Verifiser og lås godkjente rader.
-- Kontroller alle preconditions.
-- Gjennomfør avgrenset UPDATE.
-- Verifiser alle postconditions.

COMMIT;
```

Dette er transaksjonsrammen. Lever komplett, eksekverbar SQL uten uavklarte plassholdere før separat produksjonsgodkjenning.

### Obligatoriske preconditions

1. Verifiser alle fem entity-UUID-er, navn og typer.
2. Verifiser at nødvendige AI-seeds fortsatt eksisterer.
3. Hent og lås de tre konkrete comparison_pages-radene med SELECT FOR UPDATE i stabil rekkefølge.
4. Kontroller eksakt rad-ID, slug, publiseringsstatus og godkjent innholdsbaseline etter GATE A.
5. Kontroller at ingen andre endringer har skjedd siden godkjent baseline.
6. Kontroller at entity-referansene enten alle er i godkjent opprinnelig tilstand eller alle er i forventet sluttilstand.
7. Ved uventet blanding av opprinnelige og endrede referanser: avbryt.
8. Verifiser at AMD-referansen fortsatt skal være NULL.

Benytte deterministisk baselinekontroll gjennom eksakte feltverdier eller en entydig, dokumentert hash av de godkjente feltene.

Baseline for produksjonskorreksjonen skal oppdateres etter den separat godkjente innholdsoppdateringen under GATE A. Ikke bruk den nåværende utdaterte innholdsbaselinen som grunnlag for senere skriving.

### UPDATE

Begrens UPDATE til de tre godkjente rad-ID-ene.

Endre bare:

- entity_a_id
- entity_b_id

Eksisterende trigger får oppdatere updated_at.

Gjenta relevante sikkerhetsvilkår i UPDATE-betingelsen.

Kontroller faktisk antall endrede rader med GET DIAGNOSTICS eller tilsvarende dokumentert mekanisme.

Første godkjente kjøring skal endre nøyaktig tre rader og fylle ut fem referanser.

Gjentatt kjøring mot verifisert sluttilstand skal endre null rader.

Alle andre resultater skal føre til transaksjonsavbrudd.

### Postconditions

Før COMMIT skal følgende verifiseres:

- Tre godkjente sammenligningsrader har eksakt forventede referanser.
- Fem entity-referanser er utfylt.
- AMD-referansen er fortsatt NULL.
- De fem øvrige sammenligningene er urørt.
- Ingen innholdsfelt er endret gjennom GATE B.
- Ingen publiseringsstatus er endret.
- Ingen nye entities eller topics.
- Ingen endringer i articles som følge av operasjonen.
- Ingen editorial_candidate-tabeller er opprettet.
- Ingen migrasjonsendringer.

Artikkelbaseline, migrasjonsjournaler og øvrige relevante tilstander skal også dokumenteres gjennom separate read-only før/etter-kontroller.

### Rollback

Lever eksakt betinget rollback-SQL.

Rollback skal:

- Benytte samme transaksjons- og timeoutmekanisme.
- Låse de samme tre radene.
- Verifisere forventet sluttilstand.
- Kontrollere at senere redaksjonelle eller tekniske endringer ikke blir overskrevet.
- Gjenopprette de fem tidligere NULL-referansene.
- Ikke endre innhold eller publiseringsstatus.

Eksisterende touch_updated_at() setter updated_at til now() ved UPDATE.

Det opprinnelige tidsstempelet kan derfor ikke gjenopprettes identisk ved ordinær UPDATE. Dette er en dokumentert rollback-begrensning som må aksepteres før eventuell gjennomføring.

Ikke deaktiver triggeren og ikke endre databasefunksjoner for å omgå dette.

### Utførelsesmekanisme

Verifiser at komplett transaksjon med timeouts, preconditions, radlåsing og postconditions kan utføres på én databaseforbindelse.

Dersom dette ikke kan dokumenteres: NO-GO.

Ingen fallback til:

- Forenklet UPDATE.
- Separate databaseoperasjoner.
- Ukontrollerte retries.
- Automatisk migrasjon.
- Deaktivering av databasebeskyttelse.

GATE B skal ikke kjøres i produksjon under denne Build-fasen.

---

## 6. Forventet cluster-resultat

Eksisterende routeData-filter beholdes uendret.

Etter godkjent innholdsoppdatering og entity-korreksjon forventes følgende på /ai:

- ChatGPT vs Claude.
- Nvidia vs AMD.
- OpenAI vs Anthropic.

Alle tre skal være representert som faktiske HTML-ankere i rå SSR-HTML.

Eksisterende to guider skal beholdes.

Ingen nye sammenligningssider skal genereres.

Ingen hardkodede lenker skal innføres.

Ingen graf-rebuild eller kjøring av build-internal-links er nødvendig for denne navigasjonsrettingen.

Dette er forventet resultat av eksisterende loader-logikk. Faktisk produksjonsresultat må verifiseres etter godkjent datakorreksjon.

Dersom caching eller annen runtime-atferd hindrer resultatet, rapporter avviket. Ikke endre caching eller deploy automatisk.

---

## 7. GATE C – Juridisk FAQ-korreksjon på /ai

### Godkjent kodeomfang

Implementer en avgrenset retting i:

src/config/clusters.ts

Eksisterende spørsmål beholdes:

«Hvordan reguleres AI i Norge?»

Eksisterende misvisende svar fjernes.

### Nytt FAQ-svar

Per 8. desember 2026 er EUs KI-forordning (EU) 2024/1689 ennå ikke innlemmet i EØS-avtalen. Forordningen trådte i kraft i EU 1. august 2024 og får anvendelse trinnvis. Regjeringen arbeider med norsk gjennomføring gjennom en egen KI-lov. Nasjonal kommunikasjonsmyndighet (Nkom) er utpekt til rollen som koordinerende KI-tilsyn og nasjonalt kontaktpunkt.

Eksisterende norsk lovgivning, blant annet personvernregelverket, gjelder allerede ved utvikling og bruk av KI. Norske virksomheter kan også omfattes av KI-forordningen dersom de bringer KI-systemer eller KI-modeller for allmenne formål i omsetning i EU, eller i andre tilfeller som omfattes av forordningens territorielle virkeområde etter artikkel 2.

### Primærkilder

- [https://www.efta.int/eea-lex/32024r1689](https://www.efta.int/eea-lex/32024r1689)
- [https://eur-lex.europa.eu/eli/reg/2024/1689](https://eur-lex.europa.eu/eli/reg/2024/1689)
- [https://nkom.no/ki/regulering/hvem-handhever](https://nkom.no/ki/regulering/hvem-handhever)
- [https://nkom.no/ki/regulering/generell-informasjon](https://nkom.no/ki/regulering/generell-informasjon)
- [https://www.datatilsynet.no/personvern-pa-ulike-omrader/kunstig-intelligens-og-personvern/](https://www.datatilsynet.no/personvern-pa-ulike-omrader/kunstig-intelligens-og-personvern/)
- [https://www.regjeringen.no/no/sub/eos-notatbasen/notatene/2026/nov/gjennomforingsforordning-om-narmere-regler-for-kommisjonens-behandling-av-visse-saker-etter-ki-forordningen/id3192878/](https://www.regjeringen.no/no/sub/eos-notatbasen/notatene/2026/nov/gjennomforingsforordning-om-narmere-regler-for-kommisjonens-behandling-av-visse-saker-etter-ki-forordningen/id3192878/)

Kontroller at rettsstatus ikke har endret seg siden angitt kontrolltidspunkt.

Artikkel 2 er kontrollert mot EUR-Lex og skal ikke lenger behandles som generelt UNVERIFIED.

Unngå å angi en bestemt dato for norsk ikrafttredelse dersom denne ikke er endelig vedtatt.

### Arkitekturkrav

Behold én felles datakilde for:

- Synlig FAQ i ClusterPage.tsx.
- FAQPage JSON-LD i routeMetadata.ts.

Ingen duplisert FAQ-tekst i separate komponenter.

Ingen nye schema-typer.

Ingen endringer i øvrige clusters eller FAQ-er.

Dokumenter primærkildene i endringsdokumentasjonen.

Implementer og test denne rettingen i arbeidskopien under Build. Produksjonsdeploy og Publish er ikke godkjent.

---

## 8. GATE D – Forebyggende generatorretting

Status: HOLD.

Behold oppgaven som dokumentert backlog. Ikke implementer eller deploy generatorrettingen i denne Build-fasen.

Fremtidig retting skal følge følgende kontrakt:

- Eksakt normalisert navne- eller alias-match.
- Ett entydig treff gir eksisterende UUID.
- Manglende treff gir NULL og dokumentert avvik.
- Tvetydige treff krever manuell kontroll.
- Ingen automatisk opprettelse av entities.
- Ingen overskriving av eksisterende verifiserte referanser med NULL.
- Ingen ukontrollert overskriving av redaksjonelt kvalitetssikret innhold.
- Eksplisitt allow_update og godkjent innholdsbaseline ved fremtidige oppdateringer.

Verifiser eksisterende find_entity_by_normalized_name før den eventuelt gjenbrukes.

Generatoren skal ikke kjøres, aktiveres eller deployes.

---

## 9. Testimplementering

Opprett avgrensede regresjonstester i eksisterende teststruktur.

Foreslått testfil:

scripts/cluster-comparisons.test.ts

Test faktisk loadClusterRouteData med stubbet databaseklient eller eksisterende isolert testmekanisme.

Ingen endring i produksjonsloaderen med mindre et nytt, dokumentert avvik identifiseres og godkjennes separat.

### Obligatoriske tester


| ID  | Test                                         | Forventet resultat                    |
| --- | -------------------------------------------- | ------------------------------------- |
| T01 | Begge referanser NULL                        | Ingen cluster-match                   |
| T02 | Entity A er AI-seed, B er NULL               | Sammenligning kvalifiserer            |
| T03 | Begge referanser matcher AI-seeds            | Én oppføring                          |
| T04 | Ingen referanser matcher cluster             | Ingen oppføring                       |
| T05 | Upublisert sammenligning                     | Ingen offentlig oppføring             |
| T06 | Verifisert mapping for de tre AI-sidene      | Tre kvalifiserte sammenligninger      |
| T07 | Ukjent cluster                               | Eksisterende 404-håndtering           |
| T08 | Gjeldende canonical                          | Uendret                               |
| T09 | Synlig FAQ og JSON-LD                        | Samme spørsmål og svar                |
| T10 | Juridisk FAQ                                 | Oppdatert og kildebelagt              |
| T11 | Øvrige FAQ-er                                | Uendret                               |
| T12 | Eksisterende guider                          | Uendret                               |
| T13 | Datakorreksjon i isolert PostgreSQL          | Tre rader og fem referanser           |
| T14 | Gjentatt datakorreksjon i isolert PostgreSQL | Null endringer                        |
| T15 | Brutt precondition i isolert PostgreSQL      | Full rollback                         |
| T16 | Betinget rollback i isolert PostgreSQL       | Opprinnelige referanser gjenopprettes |
| T17 | Uventet senere endring                       | Rollback avbrytes                     |
| T18 | Artikkelbaseline                             | Ingen endringer                       |
| T19 | PIPELINE-02.2                                | Fortsatt NO-GO                        |


Isolerte testdata kan brukes som tekniske fixtures. De må ikke presenteres som faktisk markedsdata, produksjonsmålinger eller redaksjonelle fakta.

Ikke gjennomfør mutasjonstester eller bevisst feilutløsning i produksjonsdatabasen.

Dersom isolert PostgreSQL-testmiljø ikke er tilgjengelig, skal SQL-testene markeres UNVERIFIED. Dette blokkerer senere produksjonsgodkjenning av GATE B, men behøver ikke blokkere uavhengige, godkjente kode- og testendringer.

### Build-verifisering

Kjør eksisterende prosjektkommandoer for:

- Bun-testpakken.
- TypeScript typecheck.
- Produksjonsbuild i arbeidskopien.
- Relevante eksisterende route- og SEO-regresjonstester.

Dokumenter faktiske kommandoer, resultater, exit codes og eventuelle feil.

Ikke påstå PASS for tester som ikke er kjørt.

---

## 10. GATE E – Produksjonsverifisering

Denne porten gjennomføres først etter separat godkjente produksjonsoperasjoner.

### Etter GATE A og B

Verifiser:

- /ai returnerer HTTP 200.
- Canonical er [https://marketrends.no/ai](https://marketrends.no/ai).
- Tre forventede sammenligningslenker finnes i rå HTML.
- Ingen duplikate lenker introdusert av denne rettingen.
- Alle tre sammenligningssidene returnerer HTTP 200.
- Eksisterende canonical-adresser er uendret.
- Godkjent innhold og metadata samsvarer med produksjons-HTML.
- Ingen artikkelendringer utenfor godkjent omfang.

### Etter separat godkjent Publish av GATE C

Verifiser:

- Oppdatert FAQ i rå HTML.
- Identisk FAQ-tekst i JSON-LD.
- Eksisterende spørsmål og svar utenfor rettingen er uendret.
- /cluster/ai returnerer 308 til /ai.
- Ukjent URL returnerer 404.
- Private ruter har korrekt noindex.
- Sitemap-indeks returnerer gyldig XML.
- News Sitemap er tilgjengelig.
- Produksjonsdeploy og commit-SHA er dokumentert.

Kontroller at deploy ikke inkluderer PIPELINE-02.2 eller andre uautoriserte endringer.

Dokumenter forrige og ny deployment-ID og sikker rollback-prosedyre.

---

## 11. Godkjent gjennomføringsrekkefølge

### Fase 1 – BUILD, godkjent nå

1. Verifiser baseline.
2. Utarbeid komplette redaksjonelle oppdateringsforslag under GATE A.
3. Utarbeid komplett fremoverrettet SQL og rollback-SQL under GATE B.
4. Implementer FAQ-rettingen under GATE C i arbeidskopien.
5. Implementer relevante regresjonstester.
6. Kjør tilgjengelige isolerte tester, typecheck og build.
7. Dokumenter faktiske resultater og eksakt Git-diff.
8. Stopp ved READY_FOR_REVIEW.

Fase 1 innebærer ikke produksjonsdatabaseendringer eller Publish.

### Fase 2 – Separat godkjenning

Godkjenn redaksjonelt innhold og gjennomfør avgrenset, atomisk innholdsoppdatering av de tre eksisterende comparison_pages-radene.

Verifiser innhold, metadata og publiseringsstatus.

Oppdater baseline for GATE B.

### Fase 3 – Separat godkjenning

Gjennomfør GATE B dersom alle preconditions, isolerte tester, rollback-krav og utførelsesmekanismer har PASS.

Verifiser umiddelbart produksjonsresultatet.

### Fase 4 – Separat godkjenning

Publiser godkjent og testet FAQ-retting.

Kontroller eksakt deploy-omfang før Publish.

Gjennomfør GATE E.

GATE D forblir HOLD.

---

## 12. Tillatte endringer under Build

Tillat kun:

- Den avgrensede FAQ-rettingen i src/config/clusters.ts.
- Relevante regresjonstester.
- Redaksjonelle forslag og kildeevidens.
- Ikke-automatisk-eksekverbare SQL- og rollback-artefakter.
- Avgrenset teknisk endringsdokumentasjon.

Ikke gjør kosmetiske refaktoreringer, dependency-oppgraderinger eller andre opportunistiske forbedringer.

Lovables ordinære Git-synkronisering av godkjente Build-endringer er tillatt innenfor denne filavgrensningen.

Rapporter alle nye commits, SHA-er og eksakte filendringer.

Ingen automatiske merges, branchbytter eller endringer på release/pipeline-02-2.

---

## 13. Absolutte begrensninger

- Ingen produksjonsdatabaseendringer under Build.
- Ingen DDL-migrasjoner.
- Ingen endringer i articles.
- Ingen nye entities eller topics.
- Ingen endringer i cluster-seeds.
- Ingen graf-rebuild.
- Ingen AI Gateway-kall.
- Ingen kjøring av generate-comparisons.
- Ingen automatisk innholdsgenerering gjennom produksjonsfunksjoner.
- Ingen cron-endringer.
- Ingen secret-endringer.
- Ingen RLS-endringer.
- Ingen DNS- eller Cloudflare-endringer.
- Ingen endringer i migrasjonsjournaler.
- Ingen nye eksterne tjenester.
- Ingen Edge Function-deploy.
- Ingen Publish.
- Ingen PIPELINE-02.2-aktivering.

Ved uventede sideeffekter eller behov for endringer utenfor godkjent omfang: STOPP og rapporter.

---

## 14. Obligatorisk sluttrapport

Returner:

### A. Baseline

Faktiske SHA-er, databasetall og verifiserte forutsetninger.

### B. Implementering

Eksakt liste over opprettede og endrede filer, med formål og diff.

### C. Redaksjonell leveranse

Tre komplette innholdsforslag med primærkilder, metadata, FAQ og dokumenterte avvik.

### D. Databaseartefakter

Komplett fremoverrettet SQL, eksakt rollback-SQL, preconditions, postconditions og støttet utførelsesmekanisme.

### E. Tester

Faktisk testresultat per test, typecheck og build-resultat.

### F. Gate-status

Rapporter separat status for:

- GATE A: forslag ferdigstilt eller UNVERIFIED.
- GATE B: READY_FOR_APPROVAL eller NO-GO.
- GATE C: implementert og testet i arbeidskopien eller FAIL.
- GATE D: HOLD.
- GATE E: avventer produksjonsgodkjenning.

### G. Produksjonsintegritet

Bekreft at produksjonsdatabase, publisert deployment, cron, migrasjonsjournaler og frosset release-branch er uendret.

### H. Neste beslutning

Returner én presis forespørsel om godkjenning av neste avgrensede produksjonsoperasjon.

Ikke fortsett automatisk.

Ønsket sluttstatus for denne Build-fasen:

SEO-09C – READY_FOR_REVIEW

PIPELINE-02.2 – NO-GO

Start godkjent Build nå.
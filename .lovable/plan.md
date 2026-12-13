# PIPELINE-02.2-B — Norsk søkeordsgrunnlag: gjenbruks- og importplan

Status: kun plan og skrivebeskyttet kontroll. Ingen import, deploy, migrering, motorkjøring eller AI-kall er utført, og ingenting utføres før separat godkjenning. Piloten `8939eb30-…` (utløp 19. des. 15:54:52 UTC) er urørt.

Merking: **[VERIFISERT]** = lest i produksjon, kode eller de opplastede filene i denne økten. **[FORESLÅTT]** = ikke bygget.

## 1. Eksisterende arkitektur

[VERIFISERT]

| Del | Tilstand | Rolle i planen |
|---|---|---|
| `opportunities` | 0 rader, kun admin-tilgang | Lagringssted for importerte søkeord |
| `search_intents` | 0 rader | Leses for avstemming, skrives ikke av importen |
| `search_performance_signals` (464) og `gsc_daily_metrics` (220 unike søk) | Førstepartsdata | Holdes atskilt, kun for avstemming |
| `topics` (519), `entities` (330), 6 guider, 8 sammenligninger, 0 kunnskapssider | Publisert innhold | Avstemmingsmål |
| `cluster_definitions` (6) og `cluster_seed_nodes` (76) | Fagområdebevis | Eneste grunnlag for fagområdetilordning |
| `compute-opportunities` | Skriver bare `source = topics/entities`, sletter aldri | Uendret |
| `compute-search-intents` | Leser `topic_id`, `entity_id`, `opportunity_score` fra opptil 2 000 muligheter | Uendret |
| `orchestrate-content` | Henter bare `status = new` + «Knowledge Page» + `topic_id` satt | Må aldri treffe importerte rader |
| `ExternalSignal` | Definert i nyhetsoppdagelsen, aldri matet | Formen gjenbrukes i `metadata.external_signals` |
| `datasets` | 0 rader, åpent lesbar for alle | Brukes ikke til leverandørdata |

Konklusjon: strukturen tåler fortløpende import uten skjemaendring, fordi `status`, `source` og `metadata` er frie felt og tallkolonnene kan være tomme.

## 2. Kontroll av de opplastede filene

[VERIFISERT] `marketrends_keyword_master_2026-12-13.csv` og `.json`

| Kontroll | Resultat |
|---|---|
| Rader | 374 i begge filer, identiske verdier (0 avvik) |
| Dubletter etter normalisering | 0 |
| Marked / uttrekksdato | NO / 2026-12-13 på alle |
| Språk | `not_verified` på alle (noen engelske søk) |
| Semrush-estimat | 345 rader; 29 uten treff, alle merket UNKNOWN og tomme |
| Abency-estimat | 6 rader, lagret atskilt (3 like Semrush, 3 lavere) |
| Volum 0 | 0 rader |
| CPC 0 / KD 0 | 63 / 22 rader, rå leverandørverdier som ikke er validert |
| Negative tall, KD utenfor 0–100 | 0 |
| Kategorier | 7: finans-marked 90, teknologi-ai 77, krypto-trading 69, grunder-startups 61, penger-karriere 52, trender-analyse 13, guider-forklart 12 |
| Fagområdeforslag | investering 63, startup 61, krypto 48, ai 37, fintech 27, daytrading 21, uten 117 |
| Mål-URL | Tom på alle |
| Frøord fra forrige runde | 50, alle med |
| Leverandørintensjon og betalt konkurranse | Mangler i denne eksporten |

Utfall: 374 godtatt for visning, 0 avvist, 29 ukjente. Under grensen på 1 800 rader.

## 3. Importkontrakt

[FORESLÅTT] Filformatet over godtas som versjon 1: UTF-8, komma, desimalpunktum, tom celle = ukjent. CSV og JSON er samme datasett; bare én av dem importeres.

Lagring i `opportunities`, én rad per normalisert søkeord:

- `id`: fast, utledet av normalisert søkeord + marked, så ny import oppdaterer samme rad.
- `keyword`: normalisert form. `source`: `keyword_import`. `status`: `research` (aldri `new`).
- `search_volume`, `cpc_value`, `keyword_difficulty`, `competition_score`, `search_demand_score`, `opportunity_score`: uttrykkelig tomme. Leverandørtall legges ikke i disse kolonnene.
- `category`: kategoriforslaget. `recommended_content_type`: tom til avstemmingen er godkjent.
- `topic_id` / `entity_id`: tomme; tilknytningen ligger i `metadata.mapping`, så søkeintentmotoren og innholdsbestillingen ikke påvirkes.
- `metadata.external_signals`: én oppføring per leverandør og uttrekksdato med `provider`, `keyword_original`, `retrieved_date`, `market`, `language`, `volume`, `cpc` + `cpc_currency: USD`, `kd`, `evidence_status`, `export_ref` (filnavn) og `zero_unvalidated` der CPC eller KD er 0. Nye uttrekk legges til, eldre beholdes.
- `metadata.mapping`: kategoriforslag, fagområdeforslag, `mapping_status`, treff på emne/entitet, avstemmingsklasse og begrunnelse.
- `metadata.evidence.search_demand.basis`: `external_estimate`.

Senere leveranser kan legge til kolonnene `provider_intent` og `paid_competition` uten at kontrakten brytes.

## 4. Skjemabegrensninger og valideringskrav

[VERIFISERT]

- Tallkolonnene i `opportunities` har standardverdi 0; utelatte felt lagres som 0. De må settes tomme uttrykkelig.
- `status` har standardverdi `new`, som er det innholdsbestillingen plukker opp.
- Ingen unik sperre på søkeord, bare på `id`. Uten fast `id` gir gjentatt import dubletter.
- Motorene leser maks 2 000 muligheter uten sortering. Samlet radtall må holdes under ca. 1 800.
- Adminpanelet viser 100 rader sortert på poengsum; rader uten poengsum havner øverst.
- `search_intents` krever mal, unik mål-slug og tall som ikke kan være tomme. Ukjent etterspørsel kan ikke uttrykkes der.

[FORESLÅTT] Hele filen avvises ved: manglende søkeord/marked/dato, annet marked enn NO, ukjent kategori eller fagområde, negativt tall, KD utenfor 0–100, dato i fremtiden, dublett etter normalisering, mål-URL utenfor marketrends.no, eller radtall over grensen.

## 5. Kategori og fagområde

[VERIFISERT]

- Alle sju kategorier er dekket. Alle seks fagområder har forslag.
- Bare 21 søkeord treffer en node i `cluster_seed_nodes`. 19 av dem stemmer med filens forslag.
- 2 avvik: «datasenter» (støttenode for ai) og «resesjon» (støttenode for investering) har tomt forslag i filen.
- 238 fagområdeforslag har ikke nodebevis og er derfor forslag, ikke medlemskap.
- 117 søkeord uten fagområde ligger i penger-karriere (52), teknologi-ai (40), trender-analyse (13) og guider-forklart (12). Det er riktig: cybersikkerhet, SaaS/CRM og karriere har ikke eget fagområde.

[FORESLÅTT] Fagområde lagres som bekreftet bare for de 21; resten beholder `proposed_unverified`.

## 6. Avstemming mot eksisterende innhold

[VERIFISERT] Eksakt treff på navn, alias eller slug:

| Klasse | Antall | Eksempler |
|---|---|---|
| Eksisterende emneside | 27 | aksjer, indeksfond, inflasjon, styringsrente, kryptovaluta, daytrading, kunstig intelligens, cybersikkerhet, datasenter |
| Eksisterende entitetsside | 8 | oslo børs, bankid, bitcoin, ethereum, solana, chatgpt, mica, crispr teknologi |
| Eksisterende sammenligning | 1 | stripe vs vipps |
| Uavklart | 338 | Ingen eksakt node; 316 av dem finnes heller ikke ordrett i noen artikkeltittel |

- Tre delordstreff («fond», «ai», «saas» mot guidetitler) er regnet som uavklart; ordlikhet er ikke dekning.
- Et eksakt treff viser at siden finnes, ikke at dekningen er god nok. Det er ikke vurdert.
- Bare 7 søkeord finnes ordrett i GSC, alle med 0 klikk: anthropic børsnotering (15 visninger), aksjemarkedet (8), amerikanske utbytteaksjer (6), systemleverandør finans (4), utbytteaksjer (2), krypto nyheter (1), kryptovaluta (1).
- Per kategori, eksakt / uavklart: finans-marked 14/76, krypto-trading 9/60, teknologi-ai 9/68, grunder-startups 4/57, penger-karriere 2/50, trender-analyse 1/12, guider-forklart 0/12.

[FORESLÅTT] De 338 uavklarte fordeles manuelt på manglende emne, manglende entitet, mulig evergreen, mulig sammenligning, mulig verktøy eller irrelevant intensjon. Merkevaresøk (f.eks. bankid, chatgpt) markeres som navigasjonssøk.

## 7. Skyggerangering

[FORESLÅTT] Beregnes utenfor produksjon og leveres som fil. Ingenting lagres i poengkolonnene, og dagens formel står urørt.

- Rangering innenfor hver kategori, ikke på tvers. Volumet spenner fra 10 til 246 000, så en felles liste ville blitt dominert av «chatgpt» og «ai».
- Vises side om side: Semrush-volum, Abency-volum, KD, CPC i USD, avstemmingsklasse, GSC-visninger.
- De 29 uten volum rangeres ikke. Rader med CPC 0 eller KD 0 flagges som ikke validert.
- CPC omregnes ikke til inntekt. KD tolkes ikke som sannsynlighet. Varianter summeres ikke.
- Metoden versjoneres og resultatet merkes som estimat.

## 8. Akseptkriterier for tørrkjøring

- 0 rader skrevet; artikler 4 484 / 4 477 / 7 uendret.
- Rapport: 374 godtatt, 0 avvist, 29 ukjente, 0 dubletter.
- Ingen tom verdi lagret som 0; ingen rad med `status = new`; `topic_id`/`entity_id` tomme.
- Gjentatt kjøring av samme fil gir identisk resultat.
- Tilbakerulling: alle rader med `source = keyword_import` kan fjernes samlet uten å berøre andre rader.
- Pilot, ledger, tidsplaner, kilder og hemmeligheter uendret; 0 AI-kall.

## 9. Gjenstår

- Bekreftelse på at Semrush- og Abency-vilkårene tillater intern lagring av uttrekkene.
- Leverandørintensjon og betalt konkurranse, hvis de skal med.
- Validering av de 63 CPC-nullene og 22 KD-nullene.
- Språk per søkeord (norsk/engelsk).
- Manuell klassifisering av de 338 uavklarte og avgjørelse om de to fagområdeavvikene.
- Eget godkjent steg for første reelle import, siden det er en dataendring i produksjon.
- Avgjørelse om adminpanelets sortering: godta importerte rader øverst, eller en liten visningsendring senere (unntak fra designfrysen).

Stopp her. Ingen varige endringer er gjort.

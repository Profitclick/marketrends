# PIPELINE-02.2-B — Norsk søkeordsgrunnlag: gjenbruks- og importplan

Status: kun plan. Ingen import, deploy, migrering, kjøring eller AI-kall er utført eller inngår før separat godkjenning. Piloten `8939eb30-…` (utløp 19. des. 15:54:52 UTC) berøres ikke.

Merking: **[VERIFISERT]** = lest i produksjon/kode i denne økten. **[FORESLÅTT]** = ikke bygget.

## 1. Eksisterende arkitektur

[VERIFISERT]

| Del | Tilstand | Rolle i planen |
|---|---|---|
| `opportunities` | 0 rader, kun admin-tilgang | Lagringssted for importerte søkeord |
| `search_intents` | 0 rader, kun admin/tjeneste | Leses for avstemming, skrives ikke av importen |
| `search_performance_signals` (464) og `gsc_daily_metrics` (220 unike søk) | Førstepartsdata | Holdes atskilt, kun for avstemming |
| `topics` (519), `entities` (330), 6 guider, 8 sammenligninger, 0 kunnskapssider | Publisert innhold | Avstemmingsmål |
| `cluster_definitions` (6) og `cluster_seed_nodes` (76) | Fagområdebevis | Eneste grunnlag for fagområdetilordning |
| `compute-opportunities` | Skriver bare `source = topics/entities`, sletter aldri | Uendret |
| `compute-search-intents` | Leser `topic_id`, `entity_id`, `opportunity_score` fra opptil 2 000 muligheter | Uendret |
| `orchestrate-content` | Henter bare `status = new` + «Knowledge Page» + `topic_id` satt | Må aldri treffe importerte rader |
| `ExternalSignal` | Definert i nyhetsoppdagelsen, aldri matet | Formen gjenbrukes i `metadata.external_signals` |
| `datasets` | 0 rader, **åpent lesbar for alle** | Brukes ikke til leverandørdata |

Konklusjon: eksisterende struktur tåler fortløpende import uten skjemaendring, fordi `status`, `source` og `metadata` er frie felt og tallkolonnene kan være tomme.

## 2. Importkontrakt

[FORESLÅTT] Én fil per leveranse, UTF-8, CSV eller JSON-liste. Én rad = én observasjon (ett søkeord fra én leverandør på én dato).

Påkrevde felt:

| Felt | Regel |
|---|---|
| `keyword_original` | Nøyaktig slik leverandøren oppga det |
| `provider` | `semrush`, `abency`, `hypd`, `ahrefs`, `similarweb` |
| `country` / `language` | `NO` / `nb` (andre markeder avvises i denne fasen) |
| `retrieved_at` | ISO-dato for uttrekket |
| `evidence_status` | `verified_export`, `reported`, `estimated` eller `unknown` |

Valgfrie felt, tomt = ukjent:

| Felt | Regel |
|---|---|
| `search_volume` | Heltall per måned; tomt, aldri 0 for «mangler» |
| `cpc`, `cpc_currency` | Valuta påkrevd når CPC finnes |
| `keyword_difficulty` | 0–100 |
| `paid_competition` | 0–1 |
| `provider_intent` | Leverandørens egen kode, uendret |
| `editorial_category` | En av de sju eksisterende kategorinavnene |
| `vertical` | `ai`, `krypto`, `fintech`, `investering`, `daytrading`, `startup` eller tomt |
| `topic_slug` / `entity_slug` | Bare eksisterende slug |
| `target_url` | Bare `https://marketrends.no/…` som svarer 200 |
| `recommended_content_type` | Forslag, utløser ingenting |
| `export_ref` | Filnavn/rapport-ID fra leverandøren |

Lagring i `opportunities` (én rad per normalisert søkeord):

- `id`: fast, utledet av normalisert søkeord + land + språk, slik at ny import oppdaterer samme rad.
- `keyword`: normalisert form. `source`: `keyword_import`. `status`: `research` (aldri `new`).
- `search_volume`, `cpc_value`, `keyword_difficulty`, `competition_score`, `search_demand_score`, `opportunity_score`: uttrykkelig tomme. Leverandørtall legges ikke i disse kolonnene, siden leverandørene kan være uenige.
- `category`, `search_intent`, `recommended_content_type`: fra filen.
- `topic_id` / `entity_id`: tomme i importerte rader; tilknytningen ligger i `metadata.mapping`. Slik påvirkes ikke søkeintentmotorens oppslag eller innholdsbestillingen.
- `metadata.external_signals`: liste med én oppføring per leverandør og dato (`provider`, `keyword_original`, `retrieved_at`, `country`, `language`, `search_volume`, `cpc`, `cpc_currency`, `keyword_difficulty`, `paid_competition`, `provider_intent`, `evidence_status`, `export_ref`). Nye observasjoner legges til, eldre beholdes.
- `metadata.mapping`: kategori, fagområde, topic/entity-slug, mål-URL, avstemmingsklasse og begrunnelse.
- `metadata.evidence.search_demand.basis`: `external_estimate`.

Normalisering: små bokstaver, trimmet, enkle mellomrom, æ/ø/å beholdes. Entall/flertall og ulike intensjoner slås ikke sammen.

## 3. Skjemabegrensninger og valideringskrav

[VERIFISERT]

- Tallkolonnene i `opportunities` har standardverdi 0. En import som utelater dem lagrer 0 som målt verdi. Derfor må de settes tomme uttrykkelig.
- `status` har standardverdi `new`, som er nettopp det innholdsbestillingen plukker opp.
- Ingen unik sperre på søkeord; bare på `id`. Uten fast `id` gir gjentatt import duplikater.
- `compute-opportunities` og `compute-search-intents` leser maks 2 000 muligheter uten sortering. Samlet antall rader må holdes under ca. 1 800, ellers kan motorene miste egne rader og lage duplikater.
- Adminpanelet viser 100 rader sortert på poengsum; rader uten poengsum havner øverst. Kosmetisk, men må avklares (se punkt 8).
- `search_intents` krever mal, unik mål-slug og tall som ikke kan være tomme. Ukjent etterspørsel kan ikke uttrykkes der, så importen skriver ikke dit.

[FORESLÅTT] Valideringen avviser hele filen ved: manglende påkrevd felt, ukjent leverandør/kategori/fagområde, negativt tall, KD utenfor 0–100, CPC uten valuta, dato i fremtiden, mål-URL utenfor marketrends.no, slug som ikke finnes, eller rad som ville gitt mer enn 1 800 rader totalt. Tall 0 godtas bare når leverandøren selv oppga 0.

## 4. Søkeord til kategori og fagområde

[FORESLÅTT] Kan først fylles når filen er lastet opp. Regler:

- Kategori settes fra filen og kontrolleres mot de sju eksisterende navnene.
- Fagområde settes bare når søkeordet treffer en sterk node i `cluster_seed_nodes` (topic eller entity). Kategori alene gir aldri fagområde.
- De ti forskningsområdene i instruksen er arbeidsetiketter i `metadata.mapping`, ikke nye kategorier eller URL-er. Områder uten eget fagområde (cybersikkerhet, SaaS/CRM, karriere) får fagområde tomt.
- Eksakte dubletter slås sammen til én rad; alle leverandørobservasjoner bevares.

## 5. Avstemming mot eksisterende innhold

[FORESLÅTT] Skrivebeskyttet, i denne rekkefølgen: eksakt slug/navn/alias på topic og entity → guider og sammenligninger → mål-URL og søk i GSC → artikkeltitler. Hver rad får én klasse: dekket godt nok, forbedre eksisterende, manglende emne, manglende entitet, mulig evergreen, mulig sammenligning, mulig verktøy, irrelevant intensjon eller uavklart. Ordlikhet alene gir «uavklart», aldri «dekket». GSC-tall vises i egen kolonne og blandes ikke med leverandørtall.

## 6. Skyggerangering

[FORESLÅTT] Beregnes utenfor produksjon og leveres som fil; ingenting lagres i poengkolonnene, og dagens formel står urørt.

- Rangering innenfor hver kategori, ikke på tvers, så små kategorier ikke forsvinner.
- Innganger vises side om side: volum per leverandør, spredning mellom leverandører, KD, CPC, intensjon, avstemmingsklasse, GSC-synlighet.
- Rader uten volum rangeres ikke, de listes som «ukjent».
- CPC omregnes ikke til inntekt. KD tolkes ikke som sannsynlighet.
- Metoden versjoneres, og resultatet merkes som estimat.

## 7. Akseptkriterier for tørrkjøring

- 0 rader skrevet i alle tabeller; artikler 4 484 / 4 477 / 7 uendret.
- Valideringsrapport: godkjente, avviste (med årsak) og sammenslåtte rader.
- Ingen manglende verdi lagret som 0; ingen rad med `status = new`.
- Alle sju kategorier og seks fagområder representert, eller mangelen forklart.
- Antall rader under grensen på 1 800.
- Gjentatt kjøring av samme fil gir identisk resultat.
- Pilot, ledger, tidsplaner, kilder og hemmeligheter uendret; 0 AI-kall.

## 8. Gjenstår før noe kan utføres

- Selve filen fra ChatGPT (Semrush/Abency/HYPD), med uttrekksdato og leverandør per rad.
- Bekreftelse på at leverandørvilkårene tillater intern lagring av eksportene.
- Eget godkjent steg for første reelle import (dataendring i produksjon) og hvem som utfører den.
- Avgjørelse om adminpanelets sortering: godta at importerte rader vises øverst, eller en liten visningsendring senere (krever unntak fra designfrysen).
- Avgjørelse om tak på antall søkeord dersom datasettet er større enn 1 800.

Stopp her. Neste steg er opplasting av filen og en skrivebeskyttet tørrkjøring av valideringen.

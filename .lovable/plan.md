# TOOLS PRODUCTION RELEASE 1.1 – Renters rente-kalkulator

Status: plan, ingenting er implementert. Bygging krever egen godkjenning og kostnadstak.

## 1. Dagens tilstand (verifisert i kode og database i dag)

- `/tools` finnes som én side: `src/routes/tools.tsx` (tittel, beskrivelse, kanonisk adresse) og `src/pages/Tools.tsx` (åtte verktøy, alle merket «Kommer», ingen lenker). Det finnes ingen kalkulator, ingen underadresse under `/tools` og ingen beregningskode.
- `/tools` ligger i nettstedskartet via `PUBLIC_STATIC` i `scripts/sitemap-lib.mjs` og i den eldre forhåndsgjengivelsen (`scripts/prerender.mjs`, linje 75). `scripts/prerender-lib.test.mjs` låser listen til nøyaktig fire adresser.
- Sidene gjengis på tjeneren ved hver forespørsel. Tittel, kanonisk adresse og strukturerte data kommer fra rutens `head()` gjennom `toTanStackHead` i `src/lib/routeHead.ts`; `SEOHead` i sidekoden har ingen effekt.
- Tester kjøres med `bun test scripts`. CI kjører installasjon, lint og bygg, ikke testene.
- Søkeordsraden «renters rente kalkulator» står i researchlisten med Semrush-estimat 2 400 / KD 7 / CPC 0,66 USD (hentet 2026-12-13, språk ikke verifisert). Tallene er leverandørestimater og vises aldri offentlig. SERP-intensjonen «interaktiv kalkulator» er oppgitt av deg og er ikke kontrollert av meg.
- Ingen guide, kunnskapsside, søkeintensjon eller artikkel har «renters rente» i tittelen, så siden dupliserer ikke eksisterende innhold.

## 2. Gjenbrukbare deler som allerede finnes

- Sideramme: `Navigation`, `NewsFooter`, samme `max-w-[1200px]`-oppsett og etikett/H1-mønster som `/tools`.
- Skjema og visning: `Input`, `Label`, `Button`, `Table` i `src/components/ui`.
- Hode og strukturerte data: `toTanStackHead` med brødsmulesti og `faqSchema`; synlig FAQ-regel i `src/lib/routeMetadata.ts`.
- Varsling ved kopiering: eksisterende varslingskomponent.
- `recharts` finnes, men brukes bare i adminpanelet. Den legges ikke på en offentlig side; diagrammet tegnes som enkel SVG uten nytt bibliotek.

## 3. Foreslått løsning

Liten felles grunnmur, ingen generisk «kalkulatormotor»:

- Verktøyregister: én liste med adressenavn, navn, kort beskrivelse og status. `/tools` leser den, og bare publiserte verktøy får lenke.
- Felles sidemal for verktøy: brødsmulesti, H1, ingress, kalkulatorfelt, «Slik regner vi», spørsmål og svar, videre lesning, forbehold.
- Hver kalkulator har sin egen rene beregningsfunksjon med tester.

Kalkulatoren:

- Inndata: startkapital (kr), månedlig innskudd (kr), årlig effektiv avkastning (%), antall år.
- Regneregel: månedsrente = (1 + årlig effektiv rente)^(1/12) − 1, innskudd ved slutten av hver måned, ingen skatt, gebyrer eller inflasjon. Forutsetningene står synlig på siden.
- Resultat: sluttverdi, sum innskudd, rentes rente-effekt (avkastning), tabell år for år, stolpediagram (innskudd mot avkastning) med tabellen som tilgjengelig alternativ.
- Kopier beregning: ren tekst med inndata og resultat.
- Validering: grenser per felt, feilmelding knyttet til feltet (`aria-describedby`, `aria-invalid`), tastaturbetjening, norsk tallformat.
- Standardverdier er merket som eksempel og regnes ut på tjeneren, slik at første HTML-svar inneholder et ferdig regnestykke.

Innhold: nøktern norsk forklaring av rentes rente, formelen, tre–fire spørsmål med direkte svar som også står synlig på siden, og forbehold om at dette ikke er investeringsråd. Ingen affiliatelenker, ingen søkevolumtall, ingen bilder.

Internlenker (kontrolleres mot offentlig innhold ved bygging; bare de som faktisk svarer 200 tas med): `/investering`, `/guide/slik-investerer-du-i-indeksfond`, `/topic/indeksfond`, `/topic/pensjonssparing`, `/topic/etf-borsnoterte-fond`, `/topic/avkastning-pa-investering-roi`, og tilbake til `/tools`.

Design: siden bygges med eksisterende typografi, farger og flate, strekdelte uttrykk. Eneste endring på en eksisterende side er at `/tools` får kalkulatoren som første, klikkbare oppføring. Begrunnelsen for unntak fra designfrysen er det dokumenterte søkeordsgrunnlaget; godkjenning av planen regnes som din godkjenning av dette unntaket.

## 4. Tekniske detaljer

Nye filer:

```text
src/lib/tools/compoundInterest.ts    ren beregning + validering
src/lib/tools/registry.ts            verktøyregister
src/lib/tools/formatNumber.ts        fast norsk tallformat (likt på tjener og i nettleser)
src/components/tools/ToolPageTemplate.tsx
src/components/tools/CompoundInterestCalculator.tsx   skjema, resultat, SVG-diagram, tabell
src/routes/tools_.$slug.tsx          /tools/<verktøy>, 404 for ukjent adresse
scripts/compound-interest.test.ts
```

Endrede filer:

```text
src/pages/Tools.tsx           leser registeret, lenker publiserte verktøy
scripts/sitemap-lib.mjs       PUBLIC_STATIC + /tools/renters-rente-kalkulator
scripts/prerender.mjs         samme adresse i STATIC-listen (paritet)
scripts/prerender-lib.test.mjs  oppdatert forventet liste
src/AGENTS.md                 én regel: verktøy registreres i registeret, beregning i ren testet funksjon
```

- Ruten heter `tools_.$slug.tsx` slik at den ikke blir underside av `tools.tsx` (som ikke har plass til undersider). Ukjent adressenavn gir 404, så det finnes bare én gyldig adresse per verktøy.
- Hode: egen tittel og beskrivelse, kanonisk `https://marketrends.no/tools/renters-rente-kalkulator`, brødsmulesti Hjem → Verktøy → Renters rente-kalkulator, FAQPage som speiler synlig tekst. Ingen Organization/WebSite.
- Tallformat med egen funksjon i stedet for `Intl`, for å unngå avvik mellom tjener og nettleser ved første visning.
- Ingen nye pakker, ingen tjenerfunksjoner, ingen databasekall fra siden, ingen AI-kall. Ingenting under `supabase/` endres.

## 5. Testplan og akseptkriterier

Beregningstester (`bun test scripts`), forventede verdier regnet for hånd:

- 100 000 kr, 0 kr/md, 5 %, 10 år → 162 889 kr (avrundet).
- 0 kr, 1 000 kr/md, 0 %, 5 år → 60 000 kr, avkastning 0.
- 0 kr, 1 000 kr/md, 12 %, 1 år → sum innskudd 12 000; sluttverdi = 1 000 × ((1,12 − 1) / månedsrente).
- Årstabellen har ett innslag per år, siste år lik sluttverdi, og sum innskudd + avkastning = sluttverdi.
- Ugyldige verdier (negativ, tom, ikke-tall, over grensene, 0 år) gir feil per felt og ingen beregning.

Akseptkriterier:

- Hele testsamlingen består, typekontroll og bygg er feilfrie, lint gir ingen nye feil i nye eller endrede linjer.
- Eksisterende sider og `/tools` virker som før; ingen endring i funksjoner, database, schedulere, Gate D eller GSC.
- Ingen publisering; publisering er et eget steg du godkjenner.

## 6. Kontroll av SEO og gjengivelse

- Første HTTP-svar fra `/tools/renters-rente-kalkulator`: status 200, én H1, riktig tittel, beskrivelse, kanonisk adresse og og:url på marketrends.no, brødsmulesti og FAQ i strukturerte data, utregnet eksempel og forklaringstekst til stede uten JavaScript.
- `/tools/finnes-ikke` gir 404; `/tools` gir 200 med lenke til kalkulatoren.
- Produksjonsbygg: `sitemap-pages.xml` inneholder adressen nøyaktig én gang.
- Alle internlenker på siden svarer 200.
- Nettleserkontroll på mobil- og skrivebordsbredde: endre verdier, se oppdatert resultat, tabell og diagram, feilmelding ved ugyldig verdi, kopiering, tastaturbetjening, ingen konsollfeil.
- Ikke påstått: indeksering, rangering eller trafikk. Det måles i GSC etter publisering, som fortsatt er OBSERVATION_ONLY.

## 7. Kostnadsoverslag

- Saldo nå: 11,28 credits. Denne planleggingen har brukt ca. 1,5.
- Sammenlignbare byggeoppdrag i denne chatten kostet 2,3–2,6 credits for langt mindre arbeid.
- Overslag for bygging med tester og kontroll: 4–6 credits. Foreslått tak: 6,5. Jeg kan ikke håndheve taket teknisk, bare lese forbruket underveis og stoppe.
- Etter bygging vil det da stå igjen omtrent 4–6 credits. Løpende drift: ingen nye kostnader.

## 8. Avgrensninger

- Ingen flere kalkulatorer i denne runden (sparekalkulator 3 600 / KD 10 er en naturlig neste, men ikke del av planen).
- Ingen affiliate, ingen nye kilder, ingen endring i researchlisten.

## Valgfrie ideer (ikke med)

- Inflasjonsjustert visning og skatt på gevinst.
- WebApplication-skjema i strukturerte data.

# OPS-06A – Git & Production Reconciliation

Målt 7. desember 2026, 20:57–21:00 UTC. Alt er kun lest. Ingen kode, commits, merge, deploy, migrasjoner, databaseendringer eller publisering. PIPELINE-02.2 er ikke rørt.

## Konklusjon

- Avstemming (prosedyren nederst): **GO**, etter din godkjenning.
- PIPELINE-02.2: **NO-GO**, uendret.
- Hovedfunn: Lovable er synkronisert mot grenen `release/pipeline-02-2`, ikke `main`. Det som er publisert kommer derfor fra release-grenen og inneholder PIPELINE-02.2-koden i sovende tilstand.

## Faktiske SHA-er

| Rolle | Gren | SHA | Kilde |
|---|---|---|---|
| Publisert i produksjon | (fra `release/pipeline-02-2`) | `7dc9e825322bf66dfc77ee7e3ea666f92f8cebc4` | Publiseringsstatus, publisert 27.11.2026 09:43:03 UTC |
| Lovables arbeidskopi | `edit/ast-GW4CB4AA` | `51626c03cc4b88a9dfda775bfeee32dd19fe247b` | `git rev-parse HEAD`, rent arbeidstre |
| Synkronisert release-gren | `release/pipeline-02-2` | `51626c03cc4b88a9dfda775bfeee32dd19fe247b` | `git ls-remote` |
| main | `main` | `230f8b229a511976261aa4a92a5b4d8a8b82fe6f` | `git ls-remote` |
| Første SSR-release | `diagnostics/final-ssr-readiness` | `e1e00c0031a6215d1fe8c0154c24bf91fb431172` | `git ls-remote` |
| Pre-TanStack rollback | (commit) | `71b3410d61b9a286845b2347a6fe35745396abbe` | Finnes i historikken til main |

Live svarer HTTP 200 med deployment `psr2.715e338c-a83e-4480-a9cd-0e5c2bfca4ab`.

Historikken er lineær, uten divergens:

```text
71b3410 -> e1e00c0 -> ... -> 230f8b2 (main)
                                  |  +4 commits
                                  v
                              7dc9e82 (publisert)
                                  |  +2 automatiske commits
                                  v
                              51626c0 (arbeidskopi = release/pipeline-02-2)
```

## Filavvik

**main (`230f8b2`) -> publisert (`7dc9e82`): 21 filer, +1779 / -27.** Alle er PIPELINE-02.2:
- 3 dokumenter under `docs/`
- `supabase/functions/fetch-and-process-feeds/`: `index.ts` (endret), `bounded-generation.ts`, `candidate-registry.ts`, to testfiler
- 2 migrasjonsfiler: `20261127042841_editorial_candidate_registry.sql`, `20261127044853_editorial_generation_pilot.sql`
- `supabase/ops/revert_editorial_candidate_registry.sql`
- 11 testfiler under `supabase/tests/`

Ingen filer under `src/`, ingen sitemap-, prerender-, routing- eller SEO-filer. Nettsiden som bygges fra de to commitene er dermed lik.

**publisert (`7dc9e82`) -> arbeidskopi (`51626c0`): 2 filer, +144 / -61.** Begge er automatiske plattformfiler:
- `src/integrations/supabase/previewAuthStorage.ts`
- `src/integrations/supabase/types.ts`

**main -> arbeidskopi: 23 filer** (summen av de to over). Dette forklarer avviket på 23 filer fra OPS-06.

## Er de to automatiske endringene nødvendige og trygge?

| Fil | Hva er endret | Nødvendig for produksjon | Kompatibel |
|---|---|---|---|
| `previewAuthStorage.ts` | Tåler at nettleseren blokkerer lagring, og kjenner igjen et nytt adressemønster for forhåndsvisning | Nei. Gjelder bare forhåndsvisningen i editoren. På `marketrends.no` brukes vanlig lagring | Ja |
| `types.ts` | Regenererte typer (`ComputedFields`, `NonNullable<Json>`). Ingen nye tabeller, ingen `editorial_*` | Nei. Kun typer, ingen effekt ved kjøring | Ja. Bygg-loggen for arbeidskopien bør likevel leses før publisering |

Begge er plattformstyrte og skal ikke redigeres eller tilbakestilles for hånd.

## Risiko for utilsiktet aktivering av PIPELINE-02.2

| Sperre | Status | Evidens |
|---|---|---|
| Tabeller `editorial_*` | Finnes ikke | SQL mot `information_schema` |
| Funksjoner `*editorial_candidate*`, `reserve_editorial_generation` | Finnes ikke | SQL mot `pg_proc` |
| Migrasjonsjournal | 15 rader i drizzle-journalen, 31 i plattformjournalen, 0 treff på de to 02.2-versjonene | SQL |
| Flagget `EDITORIAL_CANDIDATE_REGISTRY_ENABLED` | Ikke opprettet. 5 hemmeligheter finnes, ingen av dem er flagget | Hemmelighetslisten |
| Kodesperre | `registry_only` krever administrator og flagg lik `true`, ellers avvises kallet | `candidate-registry.ts`, `index.ts:301` |
| Cron | Jobb 6 sender fortsatt bare `{"fetch_only":true}` | `cron.job` |
| Artikkelbaseline | 4 483 totalt, 4 477 publiserte | SQL |

Publiseringen 27.11 tok altså ikke i bruk migrasjonene: filene lå i den publiserte commiten, men tabellene finnes ikke.

Gjenstående risiko:
1. **Middels:** Arbeidskopien inneholder 02.2-versjonen av `fetch-and-process-feeds`. Neste gang den funksjonen deployes, uansett årsak, følger 02.2-koden med. Den er fortsatt sperret av flagget, men er da ikke lenger bare kildekode.
2. **Lav til middels:** De to migrasjonsfilene ligger i `supabase/migrations/` uten å være kjørt. Jeg har ikke bevis for om et fremtidig verktøy kan plukke dem opp. UNVERIFIED.
3. **UNVERIFIED:** Hvilken versjon av `fetch-and-process-feeds` som faktisk kjører. Kontrollen krever et kall til funksjonen, og det er ikke gjort.
4. **UNVERIFIED:** GitHub direkte. Jeg leser Lovables speiling av repoet, ikke github.com. Grenen `rollback/pre-tanstack-71b3410` finnes ikke i speilingen, men commit `71b3410` finnes i historikken til main.

## Anbefalt autoritativ gren og commit

- **Autoritativ gren fremover: `main`.**
- **Autoritativ commit for ren produksjon: `230f8b229a511976261aa4a92a5b4d8a8b82fe6f`** (full SSR, uten 02.2).
- `release/pipeline-02-2` beholdes urørt som parkert kandidat til 02.2 eventuelt får GO.
- `7dc9e82` er fasit på hva som er live i dag, og er rollback-punktet i prosedyren.

Begrunnelse: main er forfar til alt annet, gir samme nettside som den publiserte, og fjerner 02.2-koden fra arbeidskopien slik at den ikke kan følge med ved en tilfeldig deploy.

## Avstemmingsprosedyre

Forutsetninger før start:
- Pro-abonnementet er betalt (står som past_due fra OPS-06).
- Manuell dataeksport er tatt: More -> Database -> Manage -> Settings -> Export data.
- Du bekrefter på github.com at `main` er `230f8b2` og at `rollback/pre-tanstack-71b3410` finnes.

Steg:
1. Du bytter synkronisert gren i Project settings -> Git fra `release/pipeline-02-2` til `main`. Jeg kan ikke gjøre dette.
2. Jeg kontrollerer, kun lesing: arbeidskopien bygger på `230f8b2`, de 21 filene fra 02.2 er borte, og bare de to automatiske filene avviker.
3. Jeg leser bygg-loggen og kjører bygg med sitemaps lokalt: forventet 7 sitemap-filer, 4 477 artikler, ni XML-filer i `dist/client/`.
4. Jeg kontrollerer forhåndsvisningen med rå HTTP: forside og artikkel 200 med riktig canonical, ukjent adresse 404, `/cluster/ai` 308, private ruter med noindex.
5. Jeg bekrefter at databasen er uendret: ingen `editorial_*`, journaler 15 og 31, baseline 4 483 / 4 477.
6. Stopp. Publisering fra main er et eget valg du godkjenner separat. Produksjon kan også bli stående på `7dc9e82` inntil videre uten risiko for nettsiden.

Stoppkriterier: bygg feiler, flere enn de to automatiske filene avviker, eller baseline er endret. Da gjøres ingenting mer.

Rollback:
- Før publisering: bytt synkronisert gren tilbake til `release/pipeline-02-2`. Produksjon har ikke vært berørt.
- Etter en eventuell publisering fra main: bytt til `release/pipeline-02-2` og publiser på nytt. Det gir samme nettside som `7dc9e82`.
- Databasen berøres ikke i noe steg, så det finnes ingen data å rulle tilbake.

## Tekniske detaljer

- Målemetoder: `git ls-remote origin`, `git merge-base --is-ancestor`, `git rev-list --count`, `git diff --stat` og `--name-status`, publiseringsstatus, `curl -I`, skrivebeskyttet SQL, hemmelighetslisten (kun navn).
- `7dc9e82` har forelder `b2f7318`, som er en merge av `230f8b2` (main) og `3cf4af2` (godkjent 02.2-kandidat).
- `.lovable/project.json` er `tanstack_start_ts_current` på alle tre commitene.
- Ikke fjern de to migrasjonsfilene eller 02.2-koden fra release-grenen. De skal bare ikke ligge i arbeidskopien som produksjon bygges fra.

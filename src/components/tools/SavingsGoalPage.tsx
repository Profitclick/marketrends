import { Link } from "@tanstack/react-router";
import { ToolPageTemplate } from "@/components/tools/ToolPageTemplate";
import { SavingsGoalCalculator } from "@/components/tools/SavingsGoalCalculator";
import { COMPOUND_INTEREST_SLUG, type LiveTool } from "@/lib/tools/registry";

export function SavingsGoalPage({ tool }: { tool: LiveTool }) {
  return (
    <ToolPageTemplate
      name={tool.name}
      intro="Har du et sparemål? Legg inn beløpet du vil nå, hva du har fra før, hvor lang tid du har og hvilken avkastning du regner med. Kalkulatoren viser hvor mye du må spare hver måned."
      faq={tool.faq}
      disclaimer="Kalkulatoren er et regneeksempel og ikke investeringsråd. Resultatet bygger på forutsetningene du selv legger inn. Historisk avkastning er ingen garanti for framtidig avkastning, og investeringer i aksjer og fond kan falle i verdi."
      methodology={
        <>
          <p>
            Sparekalkulatoren regner baklengs fra målet. Først regner den ut hva startkapitalen vokser til i løpet av sparetiden.
            Det som da mangler opp til sparemålet, fordeles på like innskudd ved slutten av hver måned:
          </p>
          <p className="font-semibold">månedlig sparing = restbeløp × månedsrente / ((1 + månedsrente)<sup>antall måneder</sup> − 1)</p>
          <p>
            Månedsrenten er den renten som gir nøyaktig den årlige effektive avkastningen du oppgir: (1 + årlig avkastning)<sup>1/12</sup> − 1.
            Er avkastningen null, er månedsbeløpet restbeløpet delt på antall måneder.
          </p>
          <p>
            Månedsbeløpet rundes alltid opp til nærmeste hele krone og kontrolleres mot selve månedsregningen, slik at beløpet aldri
            blir for lavt til å nå målet. Derfor kan verdien ved slutten bli litt høyere enn sparemålet. Når startkapitalen alene
            vokser til målet eller mer, viser kalkulatoren 0 kr i månedlig sparing.
          </p>
          <p>
            Avkastningen holdes lik hvert år. Beregningen tar ikke med skatt, gebyrer eller inflasjon. Vil du heller se hva et fast
            sparebeløp vokser til, bruker du{" "}
            <Link to="/tools/$slug" params={{ slug: COMPOUND_INTEREST_SLUG }} className="underline underline-offset-4 hover:text-destructive">renters rente-kalkulatoren</Link>.
          </p>
        </>
      }
      related={
        <>
          <li><Link to="/tools/$slug" params={{ slug: COMPOUND_INTEREST_SLUG }}>Renters rente-kalkulator: se hva sparingen vokser til</Link></li>
          <li><Link to="/investering">Investering: nyheter, analyse og forklaringer</Link></li>
          <li><Link to="/guide/$slug" params={{ slug: "slik-investerer-du-i-indeksfond" }}>Guide: Slik investerer du i indeksfond</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "pensjonssparing" }}>Tema: Pensjonssparing</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "indeksfond" }}>Tema: Indeksfond</Link></li>
          <li><Link to="/tools">Alle verktøy</Link></li>
        </>
      }
    >
      <SavingsGoalCalculator />
    </ToolPageTemplate>
  );
}

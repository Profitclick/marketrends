import { Link } from "@tanstack/react-router";
import { ToolPageTemplate } from "@/components/tools/ToolPageTemplate";
import { CompoundInterestCalculator } from "@/components/tools/CompoundInterestCalculator";
import type { LiveTool } from "@/lib/tools/registry";

export function CompoundInterestPage({ tool }: { tool: LiveTool }) {
  return (
    <ToolPageTemplate
      name={tool.name}
      intro="Regn ut hva startkapital og fast månedlig sparing kan vokse til når avkastningen selv gir avkastning. Du ser sluttverdi, egne innskudd og avkastning år for år."
      faq={tool.faq}
      disclaimer="Kalkulatoren er et regneeksempel og ikke investeringsråd. Resultatet bygger på forutsetningene du selv legger inn. Historisk avkastning er ingen garanti for framtidig avkastning, og investeringer i aksjer og fond kan falle i verdi."
      methodology={
        <>
          <p>
            Renters rente oppstår når avkastningen blir stående og selv gir avkastning. Kalkulatoren regner måned for måned.
            Den årlige effektive avkastningen du oppgir, gjøres om til en månedsrente som gir nøyaktig samme årsrente:
          </p>
          <p className="font-semibold">månedsrente = (1 + årlig avkastning)<sup>1/12</sup> − 1</p>
          <p>
            Hver måned vokser saldoen med månedsrenten, og deretter legges det månedlige innskuddet til. Innskuddene regnes altså
            som satt inn ved slutten av hver måned, og det første innskuddet får avkastning fra måned to.
          </p>
          <p>
            Avkastningen holdes lik hvert år. Beregningen tar ikke med skatt, gebyrer, kurtasje eller inflasjon, og viser derfor
            nominell vekst før kostnader. «Sum innskudd» er startkapitalen pluss alle månedlige innskudd, og «avkastning» er
            forskjellen mellom verdien og summen av innskuddene.
          </p>
        </>
      }
      related={
        <>
          <li><Link to="/investering">Investering: nyheter, analyse og forklaringer</Link></li>
          <li><Link to="/guide/$slug" params={{ slug: "slik-investerer-du-i-indeksfond" }}>Guide: Slik investerer du i indeksfond</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "indeksfond" }}>Tema: Indeksfond</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "pensjonssparing" }}>Tema: Pensjonssparing</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "etf-borsnoterte-fond" }}>Tema: ETF (børsnoterte fond)</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "avkastning-pa-investering-roi" }}>Tema: Avkastning på investering (ROI)</Link></li>
          <li><Link to="/tools/$slug" params={{ slug: "sparekalkulator" }}>Sparekalkulator: hvor mye må du spare for å nå et mål?</Link></li>
          <li><Link to="/tools">Alle verktøy</Link></li>
        </>
      }
    >
      <CompoundInterestCalculator />
    </ToolPageTemplate>
  );
}

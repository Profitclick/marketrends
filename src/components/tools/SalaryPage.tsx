import { Link } from "@tanstack/react-router";
import { ToolPageTemplate } from "@/components/tools/ToolPageTemplate";
import { SalaryCalculator } from "@/components/tools/SalaryCalculator";
import { COMPOUND_INTEREST_SLUG, SAVINGS_GOAL_SLUG, type LiveTool } from "@/lib/tools/registry";

const external = "underline underline-offset-4 hover:text-destructive";

export function SalaryPage({ tool }: { tool: LiveTool }) {
  return (
    <ToolPageTemplate
      name={tool.name}
      intro="Regn om brutto lønn mellom timelønn, ukelønn, månedslønn og årslønn. Du velger selv arbeidstid per uke, og ser hva overtidstillegg og feriepenger utgjør i kroner."
      faq={tool.faq}
      disclaimer="Kalkulatoren er en omregning av brutto lønn og ikke juridisk rådgivning eller lønnsberegning fra arbeidsgiver. Den regner ikke skatt eller nettolønn. Arbeidsavtalen, tariffavtalen og loven avgjør hva du har krav på."
      methodology={
        <>
          <p>
            Kalkulatoren gjør beløpet du oppgir om til årslønn, og regner de andre periodene derfra. Et år regnes som 52 uker og
            12 måneder:
          </p>
          <p className="font-semibold">årslønn = timelønn × timer per uke × 52 = ukelønn × 52 = månedslønn × 12</p>
          <p>
            <strong>Avtalte timer per år</strong> er arbeidstiden per uke ganget med 52. Med 37,5 timer i uken blir det 1 950 timer.
            Dette tallet er en regnestørrelse som brukes til å gjøre om mellom timelønn og årslønn, ikke en lovfestet norm.
            Arbeidsmiljøloven setter grensen for alminnelig arbeidstid til 40 timer i uken, mens 37,5 timer er vanlig i tariffavtaler.
            Se{" "}
            <a href="https://www.arbeidstilsynet.no/arbeidstid-og-organisering/arbeidstid/" target="_blank" rel="noopener noreferrer" className={external}>Arbeidstilsynet om arbeidstid</a>.
          </p>
          <p>
            <strong>Faktisk arbeidede timer</strong> er avtalte timer minus ukene du oppgir som ferie og annen fri. Tallet viser
            omtrent hvor mange timer du er på jobb i løpet av et år, og påvirker ikke omregningen mellom time, uke, måned og år.
          </p>
          <p>
            <strong>Overtid:</strong> tillegget regnes i prosent av timelønnen. Loven krever minst 40 prosent tillegg for
            overtidsarbeid. Satser på 50 og 100 prosent er vanlige i tariffavtaler og arbeidsavtaler, men er da avtalt. Arbeid ut
            over avtalt arbeidstid, men innenfor lovens grense, kalles merarbeid og gir ikke lovfestet rett til overtidstillegg.
            Se{" "}
            <a href="https://info.altinn.no/starte-og-drive/arbeidsforhold/ansettelse/overtid" target="_blank" rel="noopener noreferrer" className={external}>Altinn om overtid</a>.
          </p>
          <p>
            <strong>Feriepenger</strong> regnes av feriepengegrunnlaget, som er lønnen du tjente opp året før, og ikke av årslønnen
            i kalkulatoren. Derfor har feriepengegrunnlaget et eget felt, og feriepengene legges aldri automatisk til årslønnen.
            Lovens sats er 10,2 prosent, og 12 prosent er vanlig ved avtalt fem uker ferie.
            Se{" "}
            <a href="https://www.arbeidstilsynet.no/arbeidstid-og-organisering/ferie/feriepenger/" target="_blank" rel="noopener noreferrer" className={external}>Arbeidstilsynet om feriepenger</a>.
          </p>
          <p>Alle beløp er brutto. Kalkulatoren regner ikke skatt, pensjonstrekk eller utbetalt lønn.</p>
        </>
      }
      related={
        <>
          <li><Link to="/tools/$slug" params={{ slug: SAVINGS_GOAL_SLUG }}>Sparekalkulator: hvor mye må du spare hver måned?</Link></li>
          <li><Link to="/tools/$slug" params={{ slug: COMPOUND_INTEREST_SLUG }}>Renters rente-kalkulator</Link></li>
          <li><Link to="/topic/$slug" params={{ slug: "pensjonssparing" }}>Tema: Pensjonssparing</Link></li>
          <li><Link to="/tools">Alle verktøy</Link></li>
        </>
      }
    >
      <SalaryCalculator />
    </ToolPageTemplate>
  );
}

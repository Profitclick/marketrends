// Ett register for alle verktøy: /tools-oversikten, ruten /tools/$slug og sidens metadata leser herfra.
import { Brain, Briefcase, Calculator, Percent, PieChart, Target, TrendingUp, Users, Wallet, type LucideIcon } from "lucide-react";

export interface ToolFaq { q: string; a: string }

export interface PlannedTool { status: "planned"; icon: LucideIcon; name: string; description: string }
export interface LiveTool {
  status: "live";
  slug: string;
  icon: LucideIcon;
  name: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  faq: ToolFaq[];
}
export type Tool = PlannedTool | LiveTool;

export const COMPOUND_INTEREST_SLUG = "renters-rente-kalkulator";

export const TOOLS: Tool[] = [
  {
    status: "live",
    slug: COMPOUND_INTEREST_SLUG,
    icon: Percent,
    name: "Renters rente-kalkulator",
    description: "Se hvordan startkapital og månedlig sparing vokser med renters rente, år for år.",
    metaTitle: "Renters rente-kalkulator – beregn sparing og avkastning",
    metaDescription:
      "Regn ut hvordan startkapital og månedlig sparing vokser med renters rente. Se sluttverdi, sum innskudd og avkastning år for år, med åpen regnemetode.",
    faq: [
      {
        q: "Hva er renters rente?",
        a: "Renters rente, også kalt rentesrente, betyr at avkastningen legges til beløpet og selv gir avkastning i neste periode. Derfor vokser beløpet raskere over tid enn om du bare fikk avkastning på det du selv har satt inn.",
      },
      {
        q: "Hvordan regner kalkulatoren?",
        a: "Den årlige effektive avkastningen gjøres om til en månedsrente: (1 + årlig rente) opphøyd i 1/12, minus 1. Hver måned legges månedens avkastning til saldoen, og deretter legges det månedlige innskuddet til ved slutten av måneden.",
      },
      {
        q: "Tar kalkulatoren hensyn til skatt, gebyrer og inflasjon?",
        a: "Nei. Beregningen viser nominell vekst før skatt, uten forvaltningsgebyrer, kurtasje eller prisstigning. Den faktiske kjøpekraften og det du sitter igjen med etter skatt og kostnader, vil normalt være lavere.",
      },
      {
        q: "Er avkastningen i kalkulatoren en prognose?",
        a: "Nei. Avkastningen er en forutsetning du selv velger, og den holdes lik hvert år. I virkeligheten svinger avkastningen fra år til år, og aksjer og fond kan falle i verdi.",
      },
    ],
  },
  { status: "planned", icon: Wallet, name: "Krypto-posisjonskalkulator", description: "Beregn riktig posisjonstørrelse basert på risiko." },
  { status: "planned", icon: TrendingUp, name: "Startup runway-kalkulator", description: "Hvor lenge holder kassen? Beregn runway og burn." },
  { status: "planned", icon: Calculator, name: "Burn rate-kalkulator", description: "Månedlig forbrenning av kapital." },
  { status: "planned", icon: Briefcase, name: "SaaS-verdsettelseskalkulator", description: "ARR × multiple basert på vekst og marginer." },
  { status: "planned", icon: Brain, name: "AI ROI-kalkulator", description: "Beregn avkastning på AI-investering." },
  { status: "planned", icon: Users, name: "Grunderegenkapital-kalkulator", description: "Fordel cap table mellom grunnleggere." },
  { status: "planned", icon: PieChart, name: "LTV-kalkulator", description: "Livstidsverdi per kunde." },
  { status: "planned", icon: Target, name: "CAC-kalkulator", description: "Kundeanskaffelseskostnad og payback-tid." },
];

export function getLiveTool(slug: string): LiveTool | undefined {
  return TOOLS.find((tool): tool is LiveTool => tool.status === "live" && tool.slug === slug);
}

export function toolFaqSchema(faq: ToolFaq[]): object {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

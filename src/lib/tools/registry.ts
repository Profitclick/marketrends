// Ett register for alle verktøy: /tools-oversikten, ruten /tools/$slug og sidens metadata leser herfra.
import { Banknote, Brain, Briefcase, Calculator, Percent, PieChart, PiggyBank, Target, TrendingUp, Users, Wallet, type LucideIcon } from "lucide-react";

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
export const SAVINGS_GOAL_SLUG = "sparekalkulator";
export const SALARY_SLUG = "lonnskalkulator";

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
  {
    status: "live",
    slug: SAVINGS_GOAL_SLUG,
    icon: PiggyBank,
    name: "Sparekalkulator",
    description: "Finn ut hvor mye du må spare hver måned for å nå et sparemål innen en gitt tid.",
    metaTitle: "Sparekalkulator – hvor mye må du spare hver måned?",
    metaDescription:
      "Regn ut hvor mye du må spare hver måned for å nå et sparemål. Legg inn målbeløp, startkapital, sparetid og forventet avkastning, og se utviklingen år for år.",
    faq: [
      {
        q: "Hvor mye må jeg spare i måneden for å nå sparemålet?",
        a: "Det avhenger av målbeløpet, hva du har fra før, hvor lang tid du har og hvilken avkastning du regner med. Kalkulatoren trekker fra det startkapitalen vokser til, og fordeler resten på like månedlige innskudd. Beløpet rundes opp til nærmeste hele krone, slik at målet nås.",
      },
      {
        q: "Hva er forskjellen på sparekalkulatoren og renters rente-kalkulatoren?",
        a: "Sparekalkulatoren regner baklengs: du oppgir målet, og får vite hvor mye du må spare hver måned. Renters rente-kalkulatoren regner forlengs: du oppgir hvor mye du sparer, og får vite hva beløpet vokser til.",
      },
      {
        q: "Hva skjer hvis jeg regner med null avkastning?",
        a: "Da er det månedlige sparebeløpet rett og slett det som mangler, delt på antall måneder. Mangler du 120 000 kr og har ti år på deg, må du spare 1 000 kr i måneden.",
      },
      {
        q: "Tar sparekalkulatoren hensyn til skatt, gebyrer og inflasjon?",
        a: "Nei. Beregningen er nominell og før skatt, uten forvaltningsgebyrer og prisstigning. Avkastningen er en forutsetning du selv velger, og den holdes lik hvert år. Den er ikke en prognose.",
      },
    ],
  },
  {
    status: "live",
    slug: SALARY_SLUG,
    icon: Banknote,
    name: "Lønnskalkulator",
    description: "Regn om brutto lønn mellom timelønn, ukelønn, månedslønn og årslønn, med overtidstillegg.",
    metaTitle: "Lønnskalkulator – regn om timelønn, månedslønn og årslønn",
    metaDescription:
      "Regn om brutto lønn mellom timelønn, ukelønn, månedslønn og årslønn. Velg arbeidstid per uke, og se overtidstillegg på 40, 50 og 100 prosent og feriepenger.",
    faq: [
      {
        q: "Hvordan regner jeg om årslønn til timelønn?",
        a: "Del årslønnen på avtalte timer per år. Avtalte timer er arbeidstiden per uke ganget med 52 uker. Med 37,5 timer i uken blir det 1 950 timer, og en årslønn på 585 000 kr gir da 300 kr per time.",
      },
      {
        q: "Er 1 950 timer et lovfestet årsverk?",
        a: "Nei. 1 950 timer er bare 37,5 timer ganget med 52 uker, og 37,5 timer er vanlig i mange tariffavtaler. Arbeidsmiljøloven setter grensen for alminnelig arbeidstid til 40 timer i uken. Din arbeidsavtale eller tariffavtale avgjør hva som gjelder for deg, og derfor kan du endre arbeidstiden i kalkulatoren.",
      },
      {
        q: "Hvor stort er overtidstillegget?",
        a: "Loven krever et tillegg på minst 40 prosent av timelønnen for overtidsarbeid. Høyere satser, ofte 50 eller 100 prosent, følger av tariffavtale eller arbeidsavtale. Kalkulatoren viser alle tre satsene, men den avgjør ikke hvilken sats du har krav på.",
      },
      {
        q: "Er feriepenger med i årslønnen i kalkulatoren?",
        a: "Nei. Feriepenger regnes ikke automatisk inn. Oppgir du et feriepengegrunnlag, regner kalkulatoren feriepengene for seg, som grunnlaget ganget med satsen du velger. Lovens sats er 10,2 prosent, og 12 prosent er vanlig når arbeidstakeren har avtalt fem uker ferie.",
      },
      {
        q: "Viser lønnskalkulatoren nettolønn?",
        a: "Nei. Alle beløp er brutto, altså før skatt og andre trekk. Kalkulatoren regner ikke ut skatt eller utbetalt lønn.",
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

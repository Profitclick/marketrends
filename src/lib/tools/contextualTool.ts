// Velger høyst én kalkulator som passer til en artikkel. Ren og deterministisk: ingen klokke, ingen nettverkskall.
// Presisjon går foran dekning: brede ord som «rente», «styringsrente», «BNI», «inflasjon», «sysselsetting» og
// «formue» står bevisst ikke i listene, og omtale kun i brødteksten er aldri nok.
import { COMPOUND_INTEREST_SLUG, SALARY_SLUG, SAVINGS_GOAL_SLUG, getLiveTool, type LiveTool } from "./registry";

export interface ToolMatchArticle {
  title?: string | null;
  meta_description?: string | null;
  tags?: (string | null)[] | null;
  topics?: { name?: string | null }[] | null;
  content?: string | null;
}

const SIGNALS: Record<string, string[]> = {
  [COMPOUND_INTEREST_SLUG]: [
    "renters rente(?:n)?",
    "rentes ?rente(?:n|effekt|effekten)?",
    "fondssparing(?:en)?",
    "(?:sparing|spare|sparer) i (?:aksje|indeks)?fond",
    "spareavtale(?:r|n|ne|ner)?",
    "(?:investerings|spare)horisont(?:en)?",
    "langsiktige? (?:sparing|fondssparing)",
    "(?:akkumulert|forventet|årlig) avkastning",
    "avkastning over tid",
    "aksjesparekonto(?:en)?",
  ],
  [SAVINGS_GOAL_SLUG]: [
    "sparemål(?:et|ene)?",
    "månedlige? sparing",
    "(?:spare|sparer) (?:hver måned|månedlig)",
    "sparebeløp(?:et)?",
    "bufferkonto(?:en)?",
    "buffersparing(?:en)?",
    "husholdningenes sparing",
    "sparerate(?:n)?",
    "pensjonssparing(?:en)?",
    "boligsparing(?:en)?",
    "bsu",
    "spare til (?:bolig|pensjon|egenkapital)",
  ],
  [SALARY_SLUG]: [
    "time ?lønn(?:en)?",
    "månedslønn(?:en)?",
    "årslønn(?:en)?",
    "ukelønn(?:en)?",
    "overtid(?:en)?",
    "overtidsbetaling(?:en)?",
    "overtidstillegg(?:et)?",
    "feriepenger|feriepengene",
    "brutto ?lønn(?:en)?",
    "lønn per time",
  ],
};

// Hele ord: ingen bokstav eller siffer rett før eller etter, slik at «overtid» ikke treffer «overtidig» og «bsu» ikke «absurd».
const COMPILED = Object.entries(SIGNALS).map(([slug, patterns]) => ({
  slug,
  patterns: patterns.map((p) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, "u")),
}));

const WEIGHT = { title: 3, labels: 2, description: 2, body: 1 } as const;
const BODY_CAP = 2;
/** Minste samlede evidens. Brødtekst alene gir høyst 2 og kan derfor aldri utløse en kalkulator. */
export const MIN_TOOL_SCORE = 4;
/** Minste forsprang til nest beste kalkulator; mindre enn dette regnes som tvetydig. */
export const MIN_TOOL_MARGIN = 2;
/** Minst to ulike uttrykk må støtte samme kalkulator. */
export const MIN_DISTINCT_SIGNALS = 2;

function normalize(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u00ad]/g, "")
    .replace(/[-‐‑–—_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hits(text: string, patterns: RegExp[]): number[] {
  if (!text) return [];
  return patterns.flatMap((pattern, i) => (pattern.test(text) ? [i] : []));
}

export interface ToolEvidence { score: number; distinct: number }

export function toolEvidence(article: ToolMatchArticle | null | undefined): Record<string, ToolEvidence> {
  const title = normalize(article?.title);
  const description = normalize(article?.meta_description);
  const labels = normalize(
    [...(article?.tags ?? []), ...(article?.topics ?? []).map((t) => t?.name)].filter(Boolean).join(" | "),
  );
  const body = normalize(article?.content);
  const evidence: Record<string, ToolEvidence> = {};
  for (const { slug, patterns } of COMPILED) {
    const t = hits(title, patterns);
    const l = hits(labels, patterns);
    const d = hits(description, patterns);
    const b = hits(body, patterns);
    evidence[slug] = {
      score:
        WEIGHT.title * t.length + WEIGHT.labels * l.length + WEIGHT.description * d.length + WEIGHT.body * Math.min(BODY_CAP, b.length),
      distinct: new Set([...t, ...l, ...d, ...b]).size,
    };
  }
  return evidence;
}

export function scoreTools(article: ToolMatchArticle | null | undefined): Record<string, number> {
  return Object.fromEntries(Object.entries(toolEvidence(article)).map(([slug, e]) => [slug, e.score]));
}

export function findRelevantTool(article: ToolMatchArticle | null | undefined): LiveTool | null {
  const ranked = Object.entries(toolEvidence(article)).sort((a, b) => b[1].score - a[1].score);
  const best = ranked[0];
  if (!best || best[1].score < MIN_TOOL_SCORE) return null;
  // Samme uttrykk gjentatt i tittel og brødtekst er fortsatt bare ett signal.
  if (best[1].distinct < MIN_DISTINCT_SIGNALS) return null;
  const runnerUp = ranked[1]?.[1].score ?? 0;
  if (best[1].score - runnerUp < MIN_TOOL_MARGIN) return null;
  return getLiveTool(best[0]) ?? null;
}

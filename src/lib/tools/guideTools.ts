// Redaksjonelt valgt kalkulator per guide. En guide får en kalkulator bare når den står oppført her:
// ingen automatisk matching, og høyst én kalkulator per guide.
import { COMPOUND_INTEREST_SLUG, getLiveTool, type LiveTool } from "./registry";

export const GUIDE_TOOLS: Readonly<Record<string, string>> = {
  // Guiden forklarer månedlig spareavtale i indeksfond og rentes rente-effekten over 20–30 år.
  "slik-investerer-du-i-indeksfond": COMPOUND_INTEREST_SLUG,
  // Guiden forklarer formelen kalkulatoren bruker; kalkulatoren eier selve utregningen.
  "renters-rente": COMPOUND_INTEREST_SLUG,
};

export function toolForGuide(guideSlug: string | null | undefined): LiveTool | null {
  if (!guideSlug || !Object.prototype.hasOwnProperty.call(GUIDE_TOOLS, guideSlug)) return null;
  const toolSlug = GUIDE_TOOLS[guideSlug];
  return toolSlug ? getLiveTool(toolSlug) ?? null : null;
}

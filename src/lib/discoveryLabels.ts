// Single source of truth for the headings on ranked discovery lists.
// A heading may only claim what the ranking behind it actually measures.

export type RankingBasis =
  | "measured_readership" // per-article reader counts from a registered source
  | "semantic_relations" // number of related-article links (article_relations)
  | "internal_coverage" // how often our own archive covers a topic (topics.trending_score)
  | "recency" // newest first, nothing else
  | "timeline"; // newest first, shown with each story's publication time

export type RankingWindow = "day" | "week" | "none";

/**
 * Tables that hold measured per-article readership. None exists yet, so no
 * public list may use the "measured_readership" basis. Register the table here
 * when real readership data is collected; the labels below then become usable.
 */
export const MEASURED_READERSHIP_SOURCES: readonly string[] = [];

/** Data source each basis must be backed by, as it appears in a component's query. */
export const BASIS_DATA_SOURCE: Record<RankingBasis, readonly string[]> = {
  measured_readership: MEASURED_READERSHIP_SOURCES,
  semantic_relations: ["article_relations"],
  internal_coverage: ["trending_score"],
  recency: [],
  timeline: [],
};

const LABELS: Record<RankingBasis, Record<RankingWindow, string>> = {
  measured_readership: {
    day: "Mest lest i dag",
    week: "Mest lest denne uken",
    none: "Mest lest",
  },
  semantic_relations: {
    day: "Sentralt i nyhetsbildet i dag",
    week: "Sentralt i nyhetsbildet denne uken",
    none: "Sentrale saker",
  },
  internal_coverage: {
    day: "Mest omtalte temaer",
    week: "Mest omtalte temaer",
    none: "Mest omtalte temaer",
  },
  recency: {
    day: "Flere nyheter",
    week: "Flere nyheter",
    none: "Flere nyheter",
  },
  timeline: {
    day: "Siste nytt",
    week: "Siste nytt",
    none: "Siste nytt",
  },
};

const NOTES: Record<RankingBasis, string> = {
  measured_readership: "Etter målte lesertall",
  semantic_relations: "Flest koblinger til andre saker",
  internal_coverage: "Etter antall saker i arkivet",
  recency: "Nyeste først",
  timeline: "Nyeste først",
};

export function discoveryLabel(basis: RankingBasis, window: RankingWindow = "none"): string {
  if (basis === "measured_readership" && MEASURED_READERSHIP_SOURCES.length === 0) {
    throw new Error("measured_readership has no registered data source");
  }
  return LABELS[basis][window];
}

/** Short provenance line shown next to a heading. */
export function discoveryNote(basis: RankingBasis): string {
  return NOTES[basis];
}

/** Every heading that claims measured readership, for tests. */
export const READERSHIP_CLAIMS: readonly string[] = Object.values(LABELS.measured_readership);

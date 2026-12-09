// Pure scoring for editorial opportunities. No I/O.
//
// Every number carries its basis. Nothing here estimates search volume,
// keyword difficulty, CPC, competition or revenue: with no documented provider
// connected those stay null and are labelled "unknown".

export type Basis =
  | "measured_first_party" // our own Search Console data
  | "external_estimate" // documented third-party provider (none connected)
  | "internal_signal" // derived from our own archive
  | "editorial_prior" // fixed editorial judgement, not a measurement
  | "unknown";

/** Editorial priors per category. They express editorial priority, not measured profitability. */
export const CATEGORY_COMMERCIAL_PRIOR: Record<string, number> = {
  "Krypto & Trading": 85,
  "Finans & Marked": 80,
  "Teknologi & AI": 78,
  "Penger & Karriere": 72,
  "Gründer & Startups": 65,
  "Trender & Analyse": 55,
  "Guider & Forklart": 70,
};
export const TOPIC_PRIOR_DEFAULT = 50;
export const ENTITY_PRIOR_DEFAULT = 60;

/**
 * The weights the engine already used. The search-demand share (0.30) has no
 * measured input, so it is left out and the rest is renormalised. The weights
 * are editorial and have not been calibrated against outcomes.
 */
export const WEIGHTS = { commercial_prior: 0.25, momentum: 0.15, coverage_gap: 0.20, velocity: 0.10 } as const;
export const EXCLUDED_COMPONENTS = ["search_demand"] as const;

export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

export type Visibility = {
  url: string;
  impressions_28d: number;
  clicks_28d: number;
  avg_position: number | null;
  days_with_data: number;
  observed_through: string | null;
};

export type Candidate = {
  kind: "topic" | "entity";
  id: string;
  name: string;
  slug: string;
  /** topics.category_hint or entities.type */
  classification: string | null;
  trending_score: unknown;
  velocity_score: unknown;
  momentum_score: unknown;
  items_last_7d: unknown;
  items_last_30d: unknown;
  hasKnowledge: boolean;
  hasGuide: boolean;
  hasComparison: boolean;
  visibility: Visibility | null;
};

export function recommendType(a: {
  hasKnowledge: boolean; hasGuide: boolean; hasComparison: boolean;
  itemCount: number; velocity: number; entityTrend: number;
}): string {
  if (!a.hasKnowledge && a.itemCount >= 2) return "Knowledge Page";
  if (!a.hasGuide && a.velocity >= 1) return "Guide";
  if (!a.hasComparison && a.entityTrend > 30) return "Comparison Page";
  if (a.velocity >= 2) return "News Analysis";
  return "Entity Expansion";
}

/** One row of public.opportunities, without id, status or timestamps. */
export function scoreCandidate(c: Candidate, observedAt: string) {
  const isTopic = c.kind === "topic";
  const trend = num(c.trending_score);
  const velocity = num(c.velocity_score);
  const momentum = num(c.momentum_score);
  const items7 = num(c.items_last_7d);
  const items30 = num(c.items_last_30d);

  const priorKey = c.classification ?? "";
  const prior = CATEGORY_COMMERCIAL_PRIOR[priorKey] ?? (isTopic ? TOPIC_PRIOR_DEFAULT : ENTITY_PRIOR_DEFAULT);
  const coverage = items30 >= 5 ? 80 : items30 * 12;
  const gap = clamp(100 - coverage);

  const components = {
    commercial_prior: clamp(prior),
    momentum: clamp(momentum * 8),
    coverage_gap: gap,
    velocity: clamp(velocity * 6),
  };
  const totalWeight = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  const score = clamp(
    (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[])
      .reduce((sum, k) => sum + components[k] * WEIGHTS[k], 0) / totalWeight,
  );

  const unknown = (note: string) => ({ basis: "unknown" as Basis, value: null, note });

  return {
    keyword: c.name,
    topic_id: isTopic ? c.id : null,
    entity_id: isTopic ? null : c.id,
    category: c.classification ?? (isTopic ? "Uklassifisert" : "Entity"),
    source: isTopic ? "topics" : "entities",
    search_intent: isTopic ? "informational" : "navigational",
    trend_score: trend,
    momentum_score: momentum,
    commercial_score: prior,
    // Never estimated. Null means unknown.
    competition_score: null,
    search_volume: null,
    keyword_difficulty: null,
    cpc_value: null,
    search_demand_score: null,
    coverage_score: coverage,
    geo_priority: isTopic ? 90 : 85,
    opportunity_score: round2(score),
    recommended_content_type: recommendType({
      hasKnowledge: c.hasKnowledge, hasGuide: c.hasGuide, hasComparison: c.hasComparison,
      itemCount: items30, velocity, entityTrend: isTopic ? 0 : trend,
    }),
    metadata: {
      ...(isTopic ? { topic_slug: c.slug } : { entity_slug: c.slug, entity_type: c.classification }),
      evidence: {
        observed_at: observedAt,
        search_demand: unknown("No documented external search-volume provider is connected."),
        first_party_visibility: c.visibility
          ? {
            basis: "measured_first_party" as Basis,
            source: "gsc:search_performance_signals",
            ...c.visibility,
            note: "Impressions for our own page only. Not total search demand and not article popularity.",
          }
          : unknown("No Search Console rows for this hub page."),
        internal_signals: {
          basis: "internal_signal" as Basis,
          trending_score: trend, momentum_score: momentum, velocity_score: velocity,
          items_last_7d: items7, items_last_30d: items30,
          note: "How often our own archive covers this. Not reader interest.",
        },
        external_popularity: unknown("No external popularity or engagement source is connected."),
        cross_source_coverage: unknown("Not computed."),
        commercial_intent: {
          basis: "editorial_prior" as Basis, value: prior, key: priorKey || null,
          note: "Fixed editorial prior per category. Not measured profitability.",
        },
        commercial_outcome: unknown("No measured revenue or conversion data."),
        competition: unknown("No keyword-difficulty provider is connected."),
        geo_priority: { basis: "editorial_prior" as Basis, value: isTopic ? 90 : 85 },
      },
      score: {
        components,
        weights: WEIGHTS,
        excluded: EXCLUDED_COMPONENTS,
        evidence_level: c.visibility ? "internal_plus_first_party_visibility" : "internal_only",
        note: "Editorial weights, not calibrated. Search demand is unknown and left out.",
      },
    },
  };
}

export type ScoredRow = ReturnType<typeof scoreCandidate>;
export type ExistingRow = {
  id: string; source: string | null; topic_id: string | null; entity_id: string | null;
  status: string; notes: string | null; created_at: string; metadata: Record<string, unknown> | null;
};

export const rowKey = (r: { source: string | null; topic_id: string | null; entity_id: string | null }) =>
  `${r.source}:${r.topic_id ?? r.entity_id}`;

/**
 * Builds one idempotent upsert payload. Existing rows keep their id, status,
 * notes, creation time and any workflow metadata (for example the execution
 * record written by the orchestrator). Nothing is deleted.
 */
export function mergeWithExisting(
  scored: ScoredRow[], existing: ExistingRow[], now: string, newId: () => string,
) {
  const byKey = new Map<string, ExistingRow>();
  for (const e of existing) if (!byKey.has(rowKey(e))) byKey.set(rowKey(e), e);
  const seen = new Set<string>();
  const rows = [];
  let created = 0, updated = 0;
  for (const s of scored) {
    const key = rowKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const prev = byKey.get(key);
    if (prev) updated++; else created++;
    rows.push({
      ...s,
      id: prev?.id ?? newId(),
      status: prev?.status ?? "new",
      notes: prev?.notes ?? null,
      created_at: prev?.created_at ?? now,
      updated_at: now,
      metadata: { ...(prev?.metadata ?? {}), ...s.metadata },
    });
  }
  const notRefreshed = existing.filter((e) => !seen.has(rowKey(e))).length;
  return { rows, created, updated, notRefreshed };
}

/** Search Console signals for topic and entity hub pages, keyed by content id. */
export function visibilityByContentId(
  signals: { canonical_url: string; mapping: unknown; metrics: unknown }[],
): Map<string, Visibility> {
  const out = new Map<string, Visibility>();
  for (const s of signals) {
    const mapping = (s.mapping ?? {}) as Record<string, unknown>;
    const metrics = (s.metrics ?? {}) as Record<string, unknown>;
    const id = mapping["content_id"];
    const w28 = metrics["w28"] as Record<string, unknown> | undefined;
    if (typeof id !== "string" || !w28) continue;
    const position = w28["position"];
    out.set(id, {
      url: s.canonical_url,
      impressions_28d: num(w28["impressions"]),
      clicks_28d: num(w28["clicks"]),
      avg_position: typeof position === "number" ? round2(position) : null,
      days_with_data: num(w28["days"]),
      observed_through: typeof metrics["last_seen"] === "string" ? metrics["last_seen"] as string : null,
    });
  }
  return out;
}

/** True when an evergreen slug covers the subject, e.g. "guide-til-bitcoin" for "bitcoin". */
export function slugCovers(slugs: Iterable<string>, subject: string): boolean {
  if (!subject) return false;
  for (const s of slugs) {
    if (s === subject || s.startsWith(`${subject}-`) || s.endsWith(`-${subject}`) || s.includes(`-${subject}-`)) return true;
  }
  return false;
}

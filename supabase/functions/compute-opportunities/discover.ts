// Research-only discovery registration into the existing opportunity list.
// Dry run by default. Never generates, never publishes, never calls AI.
// Identity: a deterministic id from source + normalized URL, so the existing
// primary key makes registration idempotent without a new constraint.
import {
  discoverHackerNews, normalizeDiscoveryUrl, MAX_NEW_PER_RUN, type Signal,
} from "../_shared/content-intelligence.ts";

export const DISCOVERY_SOURCE = "content_discovery";
export const DISCOVERY_STATUS = "research";
export const MAX_ITEM_READS = 30;
export const MAX_OBSERVATIONS = 14;
export const DISCOVERY_JOB = "content-discovery";

export type Observation = {
  observedAt: string; points: number | null; comments: number | null;
  sourceRank: number | null; cohort: string | null;
};
export type StoredRow = {
  id: string; source: string | null; status: string; notes: string | null;
  created_at: string; updated_at: string; metadata: Record<string, unknown> | null;
};
/** A repeat sighting: only the observation metadata, guarded by the row version that was read. */
export type ObservationPatch = { id: string; expectedUpdatedAt: string; metadata: Record<string, unknown> };
export type RegistryRow = {
  id: string; source: string; status: string; category: string | null; notes: string | null;
  keyword: null; topic_id: null; entity_id: null; opportunity_score: null; search_volume: null;
  cpc_value: null; recommended_content_type: null; created_at: string; updated_at: string;
  metadata: Record<string, unknown>;
};

/** Stable UUID (v5 layout, SHA-1) for one source + normalized URL. */
export async function discoveryId(source: string, normalizedUrl: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`marketrends:${DISCOVERY_SOURCE}:${source}:${normalizedUrl}`))).slice(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const observation = (s: Signal): Observation => ({
  observedAt: s.observedAt, points: s.value, comments: s.comments ?? null,
  sourceRank: s.sourceRank ?? null, cohort: s.cohortSelection ?? null,
});
const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Appends one observation per observation time and keeps the newest MAX_OBSERVATIONS. */
export function mergeObservations(previous: unknown, next: Observation): Observation[] {
  const kept = (Array.isArray(previous) ? previous : []).filter((o): o is Observation =>
    o !== null && typeof o === "object" && typeof (o as Observation).observedAt === "string" && (o as Observation).observedAt !== next.observedAt);
  return [...kept, next].sort((a, b) => a.observedAt.localeCompare(b.observedAt)).slice(-MAX_OBSERVATIONS);
}

export type DiscoverDeps = {
  /** Server switch. Anything but true means no requests and no writes. */
  enabled: boolean;
  dryRun: boolean;
  now: string;
  fetcher?: typeof fetch;
  loadRows(ids: string[]): Promise<StoredRow[]>;
  loadArticleUrls(urls: string[]): Promise<string[]>;
  /** Inserts new rows only; an id that already exists must be left untouched. Returns the ids inserted. */
  insertNew(rows: RegistryRow[]): Promise<string[]>;
  /** Writes metadata only, and only if the row is still at expectedUpdatedAt. False means it changed meanwhile. */
  recordObservation(patch: ObservationPatch): Promise<boolean>;
};

export async function runDiscovery(deps: DiscoverDeps) {
  const base = { ok: true, source: "hacker_news", dry_run: deps.dryRun, ai_calls: 0, generated: 0, published: 0 };
  if (deps.enabled !== true) return { ...base, skipped: "switch_off", requests: 0, writes: 0, created: 0, updated: 0, rejected: [] };

  let stored = new Map<string, StoredRow>();
  const ids = new Map<string, string>(); // sourceId -> registry id
  const result = await discoverHackerNews({
    maxItemReads: MAX_ITEM_READS, observedAt: deps.now,
    existing: async (observations) => {
      const targets: string[] = [];
      for (const o of observations) {
        const key = normalizeDiscoveryUrl(o.targetUrl);
        if (!key) continue;
        ids.set(o.sourceId, await discoveryId(o.source, key));
        targets.push(o.targetUrl, key);
      }
      const rows = await deps.loadRows([...new Set(ids.values())]);
      stored = new Map(rows.map((r) => [r.id, r]));
      const opportunityUrls = observations.filter((o) => stored.has(ids.get(o.sourceId) ?? "")).map((o) => o.targetUrl);
      return { opportunityUrls, articleUrls: await deps.loadArticleUrls([...new Set(targets)]) };
    },
  }, deps.fetcher);

  const created: RegistryRow[] = [];
  for (const row of result.preparation.rows) {
    const ci = row.metadata.content_intelligence;
    const id = ids.get(ci.signal.sourceId);
    if (!id) throw new Error("Discovery identity missing");
    created.push({
      id, source: DISCOVERY_SOURCE, status: DISCOVERY_STATUS, category: row.category, notes: null,
      keyword: null, topic_id: null, entity_id: null, opportunity_score: null, search_volume: null,
      cpc_value: null, recommended_content_type: null, created_at: deps.now, updated_at: deps.now,
      metadata: { content_intelligence: {
        version: ci.version, key: ci.key, discovery_source: ci.signal.source, source_id: ci.signal.sourceId,
        evidence_url: ci.signal.evidenceUrl, target_url: ci.key, submission_at: ci.signal.submissionAt ?? null,
        event_at: ci.signal.eventAt, freshness: ci.freshness, market: ci.signal.market, limitations: ci.signal.limitations,
        publication_eligibility: ci.publicationEligibility, norwegian_gap: ci.norwegianGap,
        norwegian_relevance: ci.norwegianRelevance, routing: ci.routing,
        first_observed_at: deps.now, last_observed_at: deps.now, observations: [observation(ci.signal)],
      } },
    });
  }
  if (created.length > MAX_NEW_PER_RUN) throw new Error("Discovery stopped: more than three new rows");

  // A repeat sighting adds an observation to its existing row; it never creates a second one.
  // It carries the observation metadata only, so editorial fields are never rewritten.
  const updated: ObservationPatch[] = [];
  const conflicts: { sourceId: string; reason: string }[] = [];
  const touched = new Map<string, string>(); // registry id -> sourceId
  for (const o of result.observations) {
    const id = ids.get(o.sourceId);
    const prev = id ? stored.get(id) : undefined;
    if (!id || !prev || touched.has(id)) continue;
    if (prev.source !== DISCOVERY_SOURCE) { conflicts.push({ sourceId: o.sourceId, reason: "id_conflict" }); continue; }
    touched.set(id, o.sourceId);
    const meta = record(prev.metadata), ci = record(meta["content_intelligence"]);
    updated.push({ id, expectedUpdatedAt: prev.updated_at,
      metadata: { ...meta, content_intelligence: { ...ci, last_observed_at: deps.now,
        observations: mergeObservations(ci["observations"], observation(o)) } } });
  }

  const summary = {
    ...base, requests: result.requests, evaluated: result.preparation.evaluated,
    created: created.length, updated: updated.length,
    rejected: [...result.preparation.rejected, ...conflicts], cohort: result.cohort,
    planned_ids: created.map((r) => r.id),
  };
  if (deps.dryRun) return { ...summary, writes: 0 };
  const inserted = created.length ? await deps.insertNew(created) : [];
  // A row that changed since it was read is skipped, never overwritten and never retried.
  let recorded = 0;
  const skipped: { sourceId: string; reason: string }[] = [];
  for (const patch of updated) {
    if (await deps.recordObservation(patch)) recorded++;
    else skipped.push({ sourceId: touched.get(patch.id) ?? "", reason: "changed_since_read" });
  }
  return { ...summary, created: inserted.length, updated: recorded,
    rejected: [...summary.rejected, ...skipped], writes: inserted.length + recorded };
}

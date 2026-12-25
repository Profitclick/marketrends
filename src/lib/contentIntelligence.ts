/** Isolated discovery preparation. No database, AI, scheduler or publishing imports. */
export const STRATEGIC_WEIGHTS = {
  popularity: 20, norwegianRelevance: 20, norwegianGap: 15, freshness: 15,
  originalValue: 10, authority: 10, commercialRelevance: 10,
} as const;
export type Dimension = keyof typeof STRATEGIC_WEIGHTS;
export type Assessment = Partial<Record<Dimension, number | null>>;
export const DISCOVERY_SOURCES = {
  hacker_news: { role: 'discovery_only', unit: 'points', access: 'official_api' },
  github: { role: 'discovery_only', unit: 'stars', access: 'official_api' },
  google_trends: { role: 'discovery_only', unit: 'relative_interest', access: 'approval_required' },
} as const;
export type Signal = {
  source: keyof typeof DISCOVERY_SOURCES; sourceId: string; value: number | null;
  observedAt: string; eventAt: string | null; submissionAt?: string | null; evidenceUrl: string; targetUrl: string;
  market: string; window: string; limitations: string;
  comments?: number | null; sourceRank?: number; cohortSelection?: string;
};
const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const round = (v: number) => Math.round(v * 100) / 100;
/** Never redistribute missing weights or turn absent inputs into zero-valued evidence. */
export function rankOpportunity(values: Assessment, confidence: number | null) {
  let observedScore = 0, assessedWeight = 0;
  for (const key of Object.keys(STRATEGIC_WEIGHTS) as Dimension[]) {
    const value = values[key];
    if (valid(value)) {
      assessedWeight += STRATEGIC_WEIGHTS[key];
      observedScore += value * STRATEGIC_WEIGHTS[key] / 100;
    }
  }
  return { observedScore: round(observedScore), assessedWeight,
    possibleRange: [round(observedScore), round(observedScore + 100 - assessedWeight)],
    evidenceConfidence: valid(confidence) ? confidence : null,
    comparableAsComplete: assessedWeight === 100 };
}
export const REQUIRED_GATES = ['evidence', 'rights', 'identity', 'readerValue', 'duplicates', 'authorization', 'editorialSafety', 'budget'] as const;
export type Gates = Record<typeof REQUIRED_GATES[number], boolean | null>;
/** Validate runtime input, not just compile-time types. */
export function publicationEligibility(gates: unknown, discoveryOnly: boolean) {
  const record = gates && typeof gates === 'object' && !Array.isArray(gates) ? gates as Record<string, unknown> : null;
  const blockers: string[] = REQUIRED_GATES.filter(key => !record || !Object.prototype.hasOwnProperty.call(record, key) || record[key] !== true);
  if (discoveryOnly !== false) blockers.push('discovery_only');
  return { status: blockers.length ? 'BLOCKED' as const : 'READY_FOR_AUTHORIZED_PIPELINE' as const, blockers };
}
export function normalizeDiscoveryUrl(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.toString();
  } catch { return null; }
}
export function signalFreshness(signal: Signal, now: string, maxAgeHours = 72) {
  const observationAge = Date.parse(now) - Date.parse(signal.observedAt);
  const eventAge = signal.eventAt ? Date.parse(now) - Date.parse(signal.eventAt) : NaN;
  if (!Number.isFinite(observationAge) || observationAge < 0 || !Number.isFinite(eventAge) || eventAge < 0) return 'UNKNOWN';
  return Math.max(observationAge, eventAge) > maxAgeHours * 3600000 ? 'STALE' : 'CURRENT';
}
/** Percentile only within identical source, market and observation window; singleton is unknown. */
export function normalizePopularity(signal: Signal, cohort: Signal[]) {
  const peers = cohort.filter(s => s.source === signal.source && s.market === signal.market && s.window === signal.window && s.observedAt === signal.observedAt)
    .filter(s => s.value !== null && Number.isFinite(s.value) && s.value >= 0);
  const unique = [...new Map(peers.map(s => [s.sourceId, s])).values()];
  if (signal.value === null || !Number.isFinite(signal.value) || signal.value < 0 || unique.length < 10 || signal.cohortSelection !== 'official_topstories_prefix' || unique.some(s => s.cohortSelection !== signal.cohortSelection) || !unique.some(s => s.sourceId === signal.sourceId)) return null;
  const below = unique.filter(s => s.value! < signal.value!).length;
  const ties = unique.filter(s => s.value === signal.value).length;
  return round(100 * (below + (ties - 1) / 2) / (unique.length - 1));
}
export type GapAssessment = {
  status: 'COVERED' | 'PARTIALLY_COVERED' | 'NO_COVERAGE_FOUND_IN_CHECKED_SAMPLE' | 'UNKNOWN';
  searchTerms: string[]; checkedSources: string[]; checkedAt: string; limitations: string;
};
/** Prepared payload for existing opportunities.metadata only; never an insert/upsert. */
export function prepareDiscoveryBatch(signals: Signal[], existingUrls: string[], now: string) {
  const seen = new Set(existingUrls.map(normalizeDiscoveryUrl).filter((v): v is string => v !== null));
  const rows: { source: string; status: string; opportunity_score: null; search_volume: null; cpc_value: null; metadata: { content_intelligence: { version: number; key: string; signal: Signal; freshness: string; popularity: number | null; publicationEligibility: string; norwegianGap: string } } }[] = [];
  const rejected: { sourceId: string; reason: string }[] = [];
  for (const signal of signals.slice(0, 3)) {
    const key = normalizeDiscoveryUrl(signal.targetUrl);
    const freshness = signalFreshness(signal, now);
    const observationAge = Date.parse(now) - Date.parse(signal.observedAt);
    const submissionAge = signal.submissionAt ? Date.parse(now) - Date.parse(signal.submissionAt) : NaN;
    const needsEnrichment = signal.eventAt === null && Number.isFinite(observationAge) && observationAge >= 0 && observationAge <= 72 * 3600000 && Number.isFinite(submissionAge) && submissionAge >= 0 && submissionAge <= 72 * 3600000;
    if (!key || seen.has(key) || (freshness !== 'CURRENT' && !needsEnrichment)) {
      rejected.push({ sourceId: signal.sourceId, reason: !key ? 'invalid_url' : seen.has(key) ? 'duplicate' : freshness.toLowerCase() });
      continue;
    }
    seen.add(key);
    rows.push({ source: 'content_discovery', status: 'research', opportunity_score: null,
      search_volume: null, cpc_value: null, metadata: { content_intelligence: {
        version: 2, key, signal, freshness: needsEnrichment ? 'REQUIRES_PRIMARY_ENRICHMENT' : freshness, popularity: normalizePopularity(signal, signals),
        publicationEligibility: 'BLOCKED_DISCOVERY_ONLY', norwegianGap: 'UNKNOWN',
      } } });
  }
  return { rows, rejected, truncated: Math.max(0, signals.length - 3), aiCalls: 0, writes: 0 };
}
/** Explicit IDs only: at most three sequential public HN reads, no retries or target-page fetches. */
export async function collectHackerNews(ids: number[], observedAt: string, fetcher: typeof fetch = fetch): Promise<Signal[]> {
  const result: Signal[] = [];
  for (const id of [...new Set(ids)].slice(0, 3)) {
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    const response = await fetcher(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) throw new Error(`HN observation stopped: HTTP ${response.status}`);
    const item = await response.json() as { id?: number; type?: string; deleted?: boolean; dead?: boolean; score?: number; descendants?: number; time?: number; url?: string } | null;
    if (!item || item.id !== id || item.type !== 'story' || item.deleted || item.dead || !item.url || !normalizeDiscoveryUrl(item.url)) continue;
    result.push({ source: 'hacker_news', sourceId: String(id), value: typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0 ? item.score : null,
      comments: typeof item.descendants === 'number' && Number.isSafeInteger(item.descendants) && item.descendants >= 0 ? item.descendants : null, observedAt, eventAt: null, submissionAt: typeof item.time === 'number' && Number.isFinite(item.time) && item.time >= 0 && item.time < 8640000000000 ? new Date(item.time * 1000).toISOString() : null,
      evidenceUrl: `https://news.ycombinator.com/item?id=${id}`, targetUrl: item.url,
      market: 'GLOBAL', window: 'cumulative_at_observation',
      limitations: 'HN points are not readership or Norwegian demand. HN submission time is not the primary event date. Primary facts and reuse rights remain unverified.' });
  }
  return result;
}

/** One list read plus at most 30 item reads, sequential, under one 15-second deadline.
 * No retries, target fetching, writes, AI or scheduling. Returned payload is research only.
 */
export async function discoverHackerNews(options: { maxItemReads: number; observedAt: string; existingUrls?: string[] }, fetcher: typeof fetch = fetch) {
  if (!Number.isSafeInteger(options.maxItemReads) || options.maxItemReads < 1 || options.maxItemReads > 30 || !Number.isFinite(Date.parse(options.observedAt))) throw new Error('Invalid discovery bounds');
  const deadline = AbortSignal.timeout(15000);
  const response = await fetcher('https://hacker-news.firebaseio.com/v0/topstories.json', { signal: deadline, redirect: 'error' });
  if (!response.ok) throw new Error(`HN discovery stopped: HTTP ${response.status}`);
  const raw: unknown = await response.json();
  if (!Array.isArray(raw) || raw.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid HN story list');
  const ids = [...new Set(raw as number[])].slice(0, options.maxItemReads);
  const observations: Signal[] = [];
  for (const [index, id] of ids.entries()) {
    const boundedFetch: typeof fetch = (input, init) => fetcher(input, { ...init, signal: deadline });
    const items = await collectHackerNews([id], options.observedAt, boundedFetch);
    for (const item of items) observations.push({ ...item, sourceRank: index + 1, cohortSelection: 'official_topstories_prefix' });
  }
  return { observations, cohort: { selection: 'official_topstories_prefix', requestedSize: options.maxItemReads, observedSize: observations.length, observedAt: options.observedAt, confidence: 'limited', limitations: 'A top-list prefix is not the HN population. Scores below ten valid observations remain unknown; larger scores describe only this snapshot cohort.' }, preparation: prepareDiscoveryBatch(observations, options.existingUrls ?? [], options.observedAt), requests: 1 + ids.length, writes: 0, aiCalls: 0 };
}

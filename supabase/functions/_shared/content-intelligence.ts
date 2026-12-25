/** Discovery selection, scoring and routing rules. Pure: no database, AI, scheduler or publishing imports. */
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
  /** Used in memory for classification only; never persisted. */
  title?: string;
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
export const PRIORITY_AREAS = ['ai', 'fintech', 'investing', 'business_automation', 'technology'] as const;
export type Area = typeof PRIORITY_AREAS[number];
const AREA_RULES: Record<Area, RegExp> = {
  ai: /\b(ai|a\.i\.|llms?|gpt|openai|anthropic|claude|gemini|mistral|deepmind|nvidia|machine learning|neural|artificial intelligence|language models?|chatbots?|copilot)\b/i,
  fintech: /\b(fintech|payments?|banks?|banking|stripe|paypal|visa|mastercard|klarna|revolut|crypto|bitcoin|ethereum|stablecoins?|blockchain|neobank|open banking)\b/i,
  investing: /\b(stocks?|shares|ipo|investors?|investments?|funding|venture|valuation|earnings|markets?|interest rates?|inflation|central banks?|acquisitions?|acquires?|merger|bonds?|etf)\b/i,
  business_automation: /\b(automation|automate[sd]?|workflows?|agents?|rpa|saas|enterprise software|productivity|erp|crm)\b/i,
  technology: /\b(security|vulnerabilit(y|ies)|backdoor|breach|cloud|semiconductors?|chips?|data cent(er|re)s?|open[- ]source|linux|quantum|cybersecurity|encryption|privacy|regulation|antitrust|software|startups?)\b/i,
};
/** First matching priority area in the fixed order above; null when no rule matches or the title is missing. */
export function classifyArea(title: string | undefined): Area | null {
  if (typeof title !== 'string' || !title.trim()) return null;
  return PRIORITY_AREAS.find(area => AREA_RULES[area].test(title)) ?? null;
}
/** Only an explicit mention counts. Popularity is never Norwegian relevance. */
export function norwegianRelevance(title: string | undefined, targetUrl: string): 'explicit_mention' | 'unknown' {
  let host = '';
  try { host = new URL(targetUrl).hostname; } catch { /* unknown */ }
  return host.endsWith('.no') || /\b(norway|norwegian|norge|norsk|oslo|nordics?|scandinavian?|equinor|telenor|norges bank|oil fund)\b/i.test(title ?? '') ? 'explicit_mention' : 'unknown';
}
const titleTokens = (title: string | undefined) => new Set((title ?? '').toLowerCase().split(/[^a-z0-9æøå]+/).filter(t => t.length > 3));
/** Best effort only: no database constraint backs event-level deduplication. */
export function sameEventTitle(a: string | undefined, b: string | undefined) {
  const x = titleTokens(a), y = titleTokens(b);
  if (x.size < 3 || y.size < 3) return false;
  const shared = [...x].filter(t => y.has(t)).length;
  return shared / (x.size + y.size - shared) >= 0.6;
}
export const ENGINES = ['news', 'evergreen', 'market_intelligence', 'comparisons', 'academy', 'interactive'] as const;
export type Engine = typeof ENGINES[number];
export const HANDOFF_EVIDENCE = ['primarySources', 'eventDate', 'materialClaims', 'sourceRights', 'norwegianRelevance', 'readerValue', 'coverageAssessment', 'duplicateEventCheck', 'contentFormat', 'persistentAuthorization'] as const;
/** Format routing only. It never grants generation or publication; publicationEligibility() decides that separately. */
export function routeOpportunity(input: { area: Area | null; freshness: string; handoff?: unknown; existingPage?: string | null; engine?: Engine }) {
  const record = input.handoff && typeof input.handoff === 'object' && !Array.isArray(input.handoff) ? input.handoff as Record<string, unknown> : null;
  const missing: string[] = HANDOFF_EVIDENCE.filter(key => !record || !Object.prototype.hasOwnProperty.call(record, key) || record[key] !== true);
  const engine: Engine = input.engine && ENGINES.includes(input.engine) ? input.engine : input.freshness === 'CURRENT' || input.freshness === 'REQUIRES_PRIMARY_ENRICHMENT' ? 'news' : 'evergreen';
  const outcome = missing.length || input.area === null ? 'research_only' as const : input.existingPage ? 'update_existing' as const : 'new_article' as const;
  return { engine, outcome, missingEvidence: missing };
}
export type ExistingContext = { opportunityUrls?: string[]; articleUrls?: string[] };
export const MAX_NEW_PER_RUN = 3;
/** Filters the whole bounded cohort first, then selects at most three. Prepared payload only; never an insert/upsert. */
export function prepareDiscoveryBatch(signals: Signal[], existing: string[] | ExistingContext, now: string) {
  const context: ExistingContext = Array.isArray(existing) ? { opportunityUrls: existing } : existing;
  const keys = (urls: string[] | undefined) => new Set((urls ?? []).map(normalizeDiscoveryUrl).filter((v): v is string => v !== null));
  const registered = keys(context.opportunityUrls), published = keys(context.articleUrls);
  const seen = new Set<string>();
  const rejected: { sourceId: string; reason: string }[] = [];
  const eligible: { key: string; signal: Signal; freshness: string; area: Area }[] = [];
  for (const signal of signals) {
    const key = normalizeDiscoveryUrl(signal.targetUrl);
    const freshness = signalFreshness(signal, now);
    const observationAge = Date.parse(now) - Date.parse(signal.observedAt);
    const submissionAge = signal.submissionAt ? Date.parse(now) - Date.parse(signal.submissionAt) : NaN;
    const needsEnrichment = signal.eventAt === null && Number.isFinite(observationAge) && observationAge >= 0 && observationAge <= 72 * 3600000 && Number.isFinite(submissionAge) && submissionAge >= 0 && submissionAge <= 72 * 3600000;
    const area = classifyArea(signal.title);
    const reason = !key ? 'invalid_url'
      : registered.has(key) ? 'duplicate_existing_opportunity'
      : published.has(key) ? 'duplicate_existing_article'
      : seen.has(key) ? 'duplicate'
      : freshness !== 'CURRENT' && !needsEnrichment ? freshness.toLowerCase()
      : area === null ? 'off_topic'
      : eligible.some(e => sameEventTitle(e.signal.title, signal.title)) ? 'duplicate_event_in_cohort' : null;
    if (reason || !key || area === null) { rejected.push({ sourceId: signal.sourceId, reason: reason ?? 'invalid_url' }); continue; }
    seen.add(key);
    eligible.push({ key, signal, freshness: needsEnrichment ? 'REQUIRES_PRIMARY_ENRICHMENT' : freshness, area });
  }
  const rank = (s: Signal) => s.sourceRank ?? Number.MAX_SAFE_INTEGER;
  eligible.sort((a, b) => PRIORITY_AREAS.indexOf(a.area) - PRIORITY_AREAS.indexOf(b.area)
    || (b.signal.value ?? -1) - (a.signal.value ?? -1) || rank(a.signal) - rank(b.signal) || a.key.localeCompare(b.key));
  for (const over of eligible.slice(MAX_NEW_PER_RUN)) rejected.push({ sourceId: over.signal.sourceId, reason: 'over_limit' });
  const rows = eligible.slice(0, MAX_NEW_PER_RUN).map(({ key, signal, freshness, area }) => ({
    source: 'content_discovery', status: 'research', opportunity_score: null, search_volume: null, cpc_value: null, category: area,
    metadata: { content_intelligence: {
      version: 3, key, signal, freshness, popularity: normalizePopularity(signal, signals),
      publicationEligibility: 'BLOCKED_DISCOVERY_ONLY' as const, norwegianGap: 'UNKNOWN' as const,
      norwegianRelevance: norwegianRelevance(signal.title, signal.targetUrl),
      routing: routeOpportunity({ area, freshness }),
    } } }));
  return { rows, rejected, evaluated: signals.length, truncated: Math.max(0, eligible.length - MAX_NEW_PER_RUN), aiCalls: 0, writes: 0 };
}
/** Explicit IDs only: at most three sequential public HN reads, no retries or target-page fetches. */
export async function collectHackerNews(ids: number[], observedAt: string, fetcher: typeof fetch = fetch): Promise<Signal[]> {
  const result: Signal[] = [];
  for (const id of [...new Set(ids)].slice(0, 3)) {
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    const response = await fetcher(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) throw new Error(`HN observation stopped: HTTP ${response.status}`);
    const item = await response.json() as { id?: number; type?: string; deleted?: boolean; dead?: boolean; title?: string; score?: number; descendants?: number; time?: number; url?: string } | null;
    if (!item || item.id !== id || item.type !== 'story' || item.deleted || item.dead || !item.url || !normalizeDiscoveryUrl(item.url)) continue;
    result.push({ source: 'hacker_news', sourceId: String(id), value: typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0 ? item.score : null,
      comments: typeof item.descendants === 'number' && Number.isSafeInteger(item.descendants) && item.descendants >= 0 ? item.descendants : null, observedAt, eventAt: null, submissionAt: typeof item.time === 'number' && Number.isFinite(item.time) && item.time >= 0 && item.time < 8640000000000 ? new Date(item.time * 1000).toISOString() : null,
      evidenceUrl: `https://news.ycombinator.com/item?id=${id}`, targetUrl: item.url,
      ...(typeof item.title === 'string' && item.title.trim() ? { title: item.title.trim().slice(0, 300) } : {}),
      market: 'GLOBAL', window: 'cumulative_at_observation',
      limitations: 'HN points are not readership or Norwegian demand. HN submission time is not the primary event date. Primary facts and reuse rights remain unverified.' });
  }
  return result;
}

/** One list read plus at most 30 item reads, sequential, under one 15-second deadline.
 * No retries, target fetching, writes, AI or scheduling. Returned payload is research only.
 */
export async function discoverHackerNews(options: { maxItemReads: number; observedAt: string; existingUrls?: string[]; existing?: (observations: Signal[]) => Promise<ExistingContext> }, fetcher: typeof fetch = fetch) {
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
  return { observations, cohort: { selection: 'official_topstories_prefix', requestedSize: options.maxItemReads, observedSize: observations.length, observedAt: options.observedAt, confidence: 'limited', limitations: 'A top-list prefix is not the HN population. Scores below ten valid observations remain unknown; larger scores describe only this snapshot cohort.' }, preparation: prepareDiscoveryBatch(observations, options.existing ? await options.existing(observations) : options.existingUrls ?? [], options.observedAt), requests: 1 + ids.length, writes: 0, aiCalls: 0 };
}

import { test, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { prepareDiscoveryBatch, routeOpportunity, publicationEligibility, classifyArea, norwegianRelevance, HANDOFF_EVIDENCE, type Signal } from '../supabase/functions/_shared/content-intelligence';
import { runDiscovery, discoveryId, mergeObservations, MAX_OBSERVATIONS, DISCOVERY_SOURCE, type ObservationPatch, type RegistryRow, type StoredRow } from '../supabase/functions/compute-opportunities/discover';
import { isOperational, isResearch } from '../src/lib/opportunitySources';

const now = '2026-12-25T13:00:00Z';
const TITLES: Record<number, string> = {
  1: 'Show HN: my weekend sourdough tracker', 2: 'Why I left the city for a cabin', 3: 'A history of medieval maps',
  4: 'OpenAI releases a new reasoning model', 5: 'Stripe launches stablecoin payments for merchants',
  6: 'Nvidia earnings beat forecasts on data center demand', 7: 'Linux backdoor found in widely used package',
  8: 'Anthropic agents automate enterprise workflows', 9: 'Central bank holds interest rates steady',
};
const sig = (id: number, extra: Partial<Signal> = {}): Signal => ({ source: 'hacker_news', sourceId: String(id), value: id * 10, comments: id,
  observedAt: now, eventAt: null, submissionAt: now, evidenceUrl: `https://news.ycombinator.com/item?id=${id}`, targetUrl: `https://example.org/${id}`,
  market: 'GLOBAL', window: 'cumulative_at_observation', limitations: 'x', sourceRank: id, cohortSelection: 'official_topstories_prefix', title: TITLES[id] ?? 'AI news', ...extra });

function fakeHn(ids: number[], status = 200) {
  const urls: string[] = [];
  const fetcher = (async (input: string | URL | Request) => {
    const url = String(input); urls.push(url);
    if (status !== 200) return new Response('', { status });
    if (url.endsWith('topstories.json')) return Response.json(ids);
    const id = Number(url.match(/item\/(\d+)/)?.[1]);
    return Response.json({ id, type: 'story', score: id * 10, descendants: id, time: Date.parse(now) / 1000, title: TITLES[id] ?? 'AI news ' + id, url: 'https://example.org/' + id });
  }) as typeof fetch;
  return { fetcher, urls };
}
function fakeDb(articles: string[] = []) {
  const table = new Map<string, StoredRow>();
  let writes = 0;
  return { table, get writes() { return writes; },
    loadRows: async (ids: string[]) => ids.flatMap(id => table.get(id) ?? []),
    loadArticleUrls: async (urls: string[]) => articles.filter(a => urls.includes(a)),
    insertNew: async (rows: RegistryRow[]) => { writes++; const out: string[] = [];
      for (const r of rows) { if (table.has(r.id)) continue; out.push(r.id);
        table.set(r.id, { ...r, updated_at: r.updated_at } as StoredRow & Record<string, unknown>); }
      return out; },
    recordObservation: async (p: ObservationPatch) => { const row = table.get(p.id);
      if (!row || row.updated_at !== p.expectedUpdatedAt) return false;
      writes++; table.set(p.id, { ...row, metadata: p.metadata, updated_at: `${p.expectedUpdatedAt}+${writes}` }); return true; } };
}

test('the whole cohort is filtered before the three are selected, with a reason for every rejection', () => {
  const stale = sig(9, { submissionAt: '2026-12-01T00:00:00Z' });
  const result = prepareDiscoveryBatch([sig(1), sig(2), sig(3), sig(4), sig(5), sig(6), sig(7), sig(8), stale, sig(4, { sourceId: '40', targetUrl: 'ftp://bad' })], [], now);
  expect(result.evaluated).toBe(10);
  expect(result.rows.map(r => r.metadata.content_intelligence.signal.sourceId)).toEqual(['8', '6', '4']);
  const reasons = Object.fromEntries(result.rejected.map(r => [r.sourceId, r.reason]));
  expect(reasons).toEqual({ '1': 'off_topic', '2': 'off_topic', '3': 'off_topic', '9': 'unknown', '40': 'invalid_url', '5': 'over_limit', '7': 'over_limit' });
  expect(result.rows.every(r => r.status === 'research' && r.opportunity_score === null)).toBe(true);
});
test('existing opportunities, existing articles and same-event titles are rejected as duplicates', () => {
  const twin = sig(40, { title: 'OpenAI releases a new reasoning model today', targetUrl: 'https://other.example/x' });
  const result = prepareDiscoveryBatch([sig(4), twin, sig(5), sig(6)], { opportunityUrls: ['https://example.org/5?utm_source=x'], articleUrls: ['https://example.org/6'] }, now);
  expect(result.rows).toHaveLength(1);
  expect(result.rejected).toEqual([{ sourceId: '40', reason: 'duplicate_event_in_cohort' }, { sourceId: '5', reason: 'duplicate_existing_opportunity' }, { sourceId: '6', reason: 'duplicate_existing_article' }]);
});
test('popularity is never Norwegian relevance; unknown stays unknown', () => {
  const row = prepareDiscoveryBatch([sig(4, { value: 99999 })], [], now).rows[0]!;
  expect(row.metadata.content_intelligence.norwegianRelevance).toBe('unknown');
  expect(row.metadata.content_intelligence.norwegianGap).toBe('UNKNOWN');
  expect(norwegianRelevance('Norges Bank cuts rates', 'https://example.org/a')).toBe('explicit_mention');
  expect(classifyArea(undefined)).toBeNull();
});
test('routing stays research-only until every handoff item is recorded, and never grants publication', () => {
  const all = Object.fromEntries(HANDOFF_EVIDENCE.map(k => [k, true]));
  expect(routeOpportunity({ area: 'ai', freshness: 'CURRENT' }).outcome).toBe('research_only');
  for (const key of HANDOFF_EVIDENCE) expect(routeOpportunity({ area: 'ai', freshness: 'CURRENT', handoff: { ...all, [key]: 'true' } }).outcome).toBe('research_only');
  expect(routeOpportunity({ area: 'ai', freshness: 'CURRENT', handoff: all })).toMatchObject({ engine: 'news', outcome: 'new_article' });
  expect(routeOpportunity({ area: 'ai', freshness: 'STALE', handoff: all, existingPage: '/ai' })).toMatchObject({ engine: 'evergreen', outcome: 'update_existing' });
  expect(publicationEligibility({ evidence: true, rights: true, identity: true, readerValue: true, duplicates: true, authorization: true, editorialSafety: true, budget: true }, true).status).toBe('BLOCKED');
});
test('switch off: no requests and no writes', async () => {
  const hn = fakeHn([4, 5]), db = fakeDb();
  const r = await runDiscovery({ enabled: false, dryRun: false, now, fetcher: hn.fetcher, ...db });
  expect(r).toMatchObject({ skipped: 'switch_off', requests: 0, writes: 0 }); expect(hn.urls).toHaveLength(0); expect(db.writes).toBe(0);
});
test('dry run reads but writes nothing', async () => {
  const hn = fakeHn([4, 5]), db = fakeDb();
  const r = await runDiscovery({ enabled: true, dryRun: true, now, fetcher: hn.fetcher, ...db });
  expect(r.created).toBe(2); expect(r.writes).toBe(0); expect(db.writes).toBe(0); expect(db.table.size).toBe(0);
});
test('registration is idempotent: a repeat run only adds observations', async () => {
  const ids = Array.from({ length: 40 }, (_, i) => i + 1), db = fakeDb(['https://example.org/9']);
  const first = fakeHn(ids);
  const a = await runDiscovery({ enabled: true, dryRun: false, now, fetcher: first.fetcher, ...db });
  expect(first.urls).toHaveLength(31);
  expect(a).toMatchObject({ created: 3, updated: 0, writes: 3, ai_calls: 0, generated: 0, published: 0 });
  expect(a.rejected.find(r => r.sourceId === '9')?.reason).toBe('duplicate_existing_article');
  const rows = [...db.table.values()];
  expect(rows.every(r => r.source === DISCOVERY_SOURCE && r.status === 'research')).toBe(true);
  expect(JSON.stringify(rows)).not.toContain('OpenAI releases');
  const later = '2026-12-25T19:25:00Z';
  const b = await runDiscovery({ enabled: true, dryRun: false, now: later, fetcher: fakeHn([30, 29, 28]).fetcher, ...db });
  expect(b).toMatchObject({ created: 0, updated: 3 }); expect(db.table.size).toBe(3);
  const ci = (rows[0] && db.table.get(rows[0].id)?.metadata?.['content_intelligence']) as { observations: unknown[]; first_observed_at: string; publication_eligibility: string };
  expect(ci.observations).toHaveLength(2); expect(ci.first_observed_at).toBe(now); expect(ci.publication_eligibility).toBe('BLOCKED_DISCOVERY_ONLY');
  const c = await runDiscovery({ enabled: true, dryRun: false, now: later, fetcher: fakeHn([30, 29, 28]).fetcher, ...db });
  expect(c.created).toBe(0);
  expect((db.table.get(rows[0]!.id)?.metadata?.['content_intelligence'] as { observations: unknown[] }).observations).toHaveLength(2);
});
test('a repeat sighting keeps every editorial field and all other metadata', async () => {
  const db = fakeDb();
  await runDiscovery({ enabled: true, dryRun: false, now, fetcher: fakeHn([4]).fetcher, ...db });
  const row = [...db.table.values()][0]! as StoredRow & Record<string, unknown>;
  const edited = { ...row, status: 'dismissed', notes: 'not for us', category: 'AI', keyword: 'resonneringsmodell', topic_id: 't1', entity_id: 'e1',
    opportunity_score: 71, search_volume: 900, cpc_value: 12, recommended_content_type: 'guide', metadata: { ...row.metadata, evidence: { reviewer: 'admin' } } };
  db.table.set(row.id, edited);
  const r = await runDiscovery({ enabled: true, dryRun: false, now: '2026-12-26T07:25:00Z', fetcher: fakeHn([4]).fetcher, ...db });
  expect(r).toMatchObject({ created: 0, updated: 1 });
  const after = db.table.get(row.id)! as StoredRow & Record<string, unknown>;
  expect(after).toMatchObject({ status: 'dismissed', notes: 'not for us', category: 'AI', keyword: 'resonneringsmodell', topic_id: 't1', entity_id: 'e1',
    opportunity_score: 71, search_volume: 900, cpc_value: 12, recommended_content_type: 'guide' });
  expect(after.metadata?.['evidence']).toEqual({ reviewer: 'admin' });
  expect((after.metadata?.['content_intelligence'] as { observations: unknown[] }).observations).toHaveLength(2);
});
test('a row changed after it was read is skipped, not overwritten and not retried', async () => {
  const db = fakeDb();
  await runDiscovery({ enabled: true, dryRun: false, now, fetcher: fakeHn([4]).fetcher, ...db });
  const row = [...db.table.values()][0]!;
  let calls = 0;
  const racing = { ...db, recordObservation: async (p: ObservationPatch) => { calls++;
    db.table.set(row.id, { ...db.table.get(row.id)!, notes: 'edited during the run', updated_at: 'newer' }); return db.recordObservation(p); } };
  const r = await runDiscovery({ enabled: true, dryRun: false, now: '2026-12-26T07:25:00Z', fetcher: fakeHn([4]).fetcher, ...racing });
  expect(r).toMatchObject({ updated: 0, writes: 0 }); expect(calls).toBe(1);
  expect(r.rejected).toContainEqual({ sourceId: '4', reason: 'changed_since_read' });
  expect(db.table.get(row.id)?.notes).toBe('edited during the run');
  expect((db.table.get(row.id)?.metadata?.['content_intelligence'] as { observations: unknown[] }).observations).toHaveLength(1);
});
test('the runner writes metadata only on a repeat sighting and never upserts over an existing row', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, '..', 'supabase/functions/compute-opportunities/index.ts'), 'utf8');
  expect(src).toContain('.update({ metadata: patch.metadata })');
  expect(src).toContain('.eq("updated_at", patch.expectedUpdatedAt)');
  expect(src).toContain('ignoreDuplicates: true');
});
test('a failed source response stops the run without a retry or a write', async () => {
  const hn = fakeHn([4], 503), db = fakeDb();
  await expect(runDiscovery({ enabled: true, dryRun: false, now, fetcher: hn.fetcher, ...db })).rejects.toThrow('HTTP 503');
  expect(hn.urls).toHaveLength(1); expect(db.writes).toBe(0);
});
test('stable identity and bounded observation history', async () => {
  expect(await discoveryId('hacker_news', 'https://example.org/1')).toBe(await discoveryId('hacker_news', 'https://example.org/1'));
  expect(await discoveryId('hacker_news', 'https://example.org/1')).not.toBe(await discoveryId('github', 'https://example.org/1'));
  expect(await discoveryId('hacker_news', 'https://example.org/1')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  let list: unknown = [];
  for (let i = 0; i < 20; i++) list = mergeObservations(list, { observedAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z`, points: i, comments: null, sourceRank: null, cohort: null });
  expect(list as unknown[]).toHaveLength(MAX_OBSERVATIONS);
  expect((list as { points: number }[])[0]?.points).toBe(6);
});
test('discovery rows are research, never operative, and the dispatcher only takes new knowledge-page rows', () => {
  expect(isOperational({ source: DISCOVERY_SOURCE })).toBe(false);
  expect(isResearch({ source: DISCOVERY_SOURCE, status: 'research' })).toBe(true);
  const read = (rel: string) => fs.readFileSync(path.join(import.meta.dir, '..', rel), 'utf8');
  const dispatcher = read('supabase/functions/orchestrate-content/index.ts');
  expect(dispatcher).toContain('.eq("status", "new")'); expect(dispatcher).toContain('.not("topic_id", "is", null)');
  const runner = read('supabase/functions/compute-opportunities/discover.ts') + read('supabase/functions/_shared/content-intelligence.ts');
  expect(runner).not.toMatch(/ai-gateway|openai\.com|generate-|publish_editorial|articles"\)\s*\.(insert|update|upsert)/);
});

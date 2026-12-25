import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runDiagnostics } from '../supabase/functions/fetch-and-process-feeds/run-diagnostics';
import { discover } from '../supabase/functions/fetch-and-process-feeds/discovery';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const NB = '52e8ce29-2dfa-4225-b56f-ac2d237bc839', SSB = '063a4054-e1cc-4461-8b1a-7fc20b873637', DOWN = '11111111-1111-4111-8111-111111111111';
const base = { now: NOW, build: 'build-x', gate: 'gate-y' };
const item = (feedId: string, link: string, pubDate: string) => ({ feedId, link, pubDate });

test('a silent feed, a fresh feed and a failing feed are each reported on their own', () => {
  const report = runDiagnostics({
    ...base,
    feeds: [{ feed_id: NB, name: 'Norges Bank', status: 200 }, { feed_id: SSB, name: 'SSB', status: 200 },
      { feed_id: DOWN, name: 'Down', status: null, error: 'timeout' }],
    items: [
      item(NB, 'https://www.norges-bank.no/aktuelt/a', '2026-12-17T09:00:00Z'),
      item(SSB, 'https://www.ssb.no/b', '2026-12-25T07:00:00Z'),
      item(SSB, 'https://www.ssb.no/c', 'not a date'),
    ],
    candidates: [
      { sourceKey: 'norges-bank.no/aktuelt/a', reasons: ['stale'], qualified: false },
      { sourceKey: 'ssb.no/b', reasons: [], qualified: true },
      { sourceKey: 'ssb.no/c', reasons: ['invalid_publication_time', 'not_material'], qualified: false },
    ],
    evidence: [{ source_key: 'ssb.no/b', reason: null }],
  });
  const [nb, ssb, down] = report.feeds;
  expect([report.build, report.gate, report.discovery, report.feeds_read, report.feeds_failed]).toEqual(['build-x', 'gate-y', 'evaluated', 2, 1]);
  expect(nb).toMatchObject({ state: 'ok', items: 1, dated_items: 1, newest_item_at: '2026-12-17T09:00:00.000Z', newest_age_hours: 195, qualified: 0, rejected: { stale: 1 } });
  expect(ssb).toMatchObject({ items: 2, dated_items: 1, newest_age_hours: 5, qualified: 1, rejected: { invalid_publication_time: 1, not_material: 1 }, evidence: { ok: 1 } });
  expect(down).toMatchObject({ state: 'fetch_failed', http_status: null, error: 'timeout', items: 0, newest_item_at: null, newest_age_hours: null, qualified: 0 });
});

test('without a discovery result the counts stay unknown, never zero', () => {
  const report = runDiagnostics({ ...base, feeds: [{ feed_id: NB, name: 'Norges Bank', status: 200 }],
    items: [item(NB, 'https://www.norges-bank.no/aktuelt/a', '2026-12-25T09:00:00Z')], candidates: null });
  expect(report.discovery).toBe('not_evaluated');
  expect(report.feeds[0]).toMatchObject({ qualified: null, rejected: null, evidence: null, newest_age_hours: 3 });
});

test('HTTP errors, empty feeds, unregistered hosts and repeated links are named', () => {
  const report = runDiagnostics({ ...base,
    feeds: [{ feed_id: NB, name: 'A', status: 503 }, { feed_id: SSB, name: 'B', status: 200 }, { feed_id: DOWN, name: 'C', status: 200 }],
    items: [item(DOWN, 'https://unknown.example/x', '2026-12-25T09:00:00Z'), item(DOWN, 'https://unknown.example/x?utm_source=rss', '2026-12-25T09:00:00Z')],
    candidates: [] });
  expect(report.feeds.map(feed => feed.state)).toEqual(['http_error', 'empty', 'ok']);
  expect(report.feeds[2].rejected).toEqual({ unregistered_source: 1, repeated_url: 1 });
});

test('the reasons come straight from the real discovery rules', () => {
  const items = [{ title: 'Styringsrenten holdes uendret', link: 'https://www.norges-bank.no/aktuelt/nyheter/rente', description: 'Norges Bank holder styringsrenten uendret.', pubDate: '2026-12-17T09:00:00Z' }];
  const report = runDiagnostics({ ...base, feeds: [{ feed_id: NB, name: 'Norges Bank', status: 200 }],
    items: [item(NB, items[0].link, items[0].pubDate)], candidates: discover(items, { now: NOW }) });
  expect(report.feeds[0].qualified).toBe(0);
  expect(report.feeds[0].rejected?.stale).toBe(1);
});

test('every journal entry of the collection run carries the diagnostics, and a failed lookup cannot fail a fetch-only run', () => {
  const source = readFileSync('supabase/functions/fetch-and-process-feeds/index.ts', 'utf8');
  expect(source.match(/diagnostics: diagnose\(/g)?.length).toBe(3);
  expect(source).toContain('await runDiscovery().catch(() => null)');
  expect(source).toContain('build: BUILD_ID, gate: GATE_VERSION');
});

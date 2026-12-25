import { test, expect } from 'bun:test';
import { parsePilotScope, feedInPilotScope, candidateScopeBlocker, scopeChanged, MAX_AUTHORIZED_FEEDS, PILOT_LIMITS } from '../supabase/functions/fetch-and-process-feeds/pilot-controls';

const NB = '52e8ce29-2dfa-4225-b56f-ac2d237bc839', SSB = '063a4054-e1cc-4461-8b1a-7fc20b873637', OTHER = '11111111-1111-4111-8111-111111111111';
const base = { active: true, max_published_per_24h: 1, content_profile: 'short_news' };
const legacy = { ...base, allowed_feed_id: NB, source_prefixes: ['www.norges-bank.no/aktuelt/'] };
const multi = { ...base, authorization_mode: 'multi_feed', feeds: [
  { feed_id: NB, source_prefixes: ['www.norges-bank.no/aktuelt/'] }, { feed_id: SSB, source_prefixes: ['www.ssb.no/'] }] };

test('the existing single-feed record still reads as legacy and allows exactly that feed', () => {
  for (const raw of [legacy, { ...legacy, authorization_mode: 'legacy_single_feed' }]) {
    const scope = parsePilotScope(raw)!;
    expect(scope.mode).toBe('legacy_single_feed'); expect(Object.keys(scope.feeds)).toEqual([NB]);
    expect(candidateScopeBlocker(NB, 'www.norges-bank.no/aktuelt/x', scope)).toBeNull();
    expect(candidateScopeBlocker(SSB, 'www.norges-bank.no/aktuelt/x', scope)).toBe('feed_not_allowed');
  }
});
test('multi-feed allows only listed feeds; the legacy feed id never extends the list', () => {
  const scope = parsePilotScope({ ...multi, allowed_feed_id: OTHER })!;
  expect(scope.mode).toBe('multi_feed'); expect(scope.allowedFeedId).toBeNull();
  expect(Object.keys(scope.feeds).sort()).toEqual([SSB, NB].sort());
  expect(candidateScopeBlocker(OTHER, 'www.ssb.no/a', scope)).toBe('feed_not_allowed');
  expect(feedInPilotScope(OTHER, 'www.ssb.no', scope)).toBe(false);
  expect(candidateScopeBlocker(SSB, 'www.ssb.no/a', scope)).toBeNull();
});
test('feed identity, host and evidence path must agree: one feed cannot borrow another feed\'s prefixes', () => {
  const scope = parsePilotScope(multi)!;
  expect(candidateScopeBlocker(SSB, 'www.norges-bank.no/aktuelt/x', scope)).toBe('source_not_allowed');
  expect(candidateScopeBlocker(NB, 'www.norges-bank.no/statistikk/x', scope)).toBe('source_not_allowed');
  expect(feedInPilotScope(SSB, 'www.norges-bank.no', scope)).toBe(false);
  expect(feedInPilotScope(SSB, 'www.ssb.no', scope)).toBe(true);
  expect(candidateScopeBlocker(null, 'www.ssb.no/a', scope)).toBe('feed_identity_missing');
  expect(candidateScopeBlocker(SSB, null, scope)).toBe('source_not_allowed');
  expect(candidateScopeBlocker(SSB, 'www.ssb.no/a', null)).toBe('feed_authorization_missing');
});
test('empty, unreadable or ambiguous configuration authorises nothing', () => {
  const f = multi.feeds;
  const bad: unknown[] = [null, 'x', {}, { ...multi, feeds: [] }, { ...multi, feeds: 'all' }, { ...multi, feeds: undefined },
    { ...multi, feeds: [f[0], f[0]] }, { ...multi, feeds: [{ feed_id: SSB }] }, { ...multi, feeds: [{ feed_id: SSB, source_prefixes: [] }] },
    { ...multi, feeds: [{ feed_id: 'ssb', source_prefixes: ['www.ssb.no/'] }] }, { ...multi, feeds: [{ feed_id: SSB, source_prefixes: ['ssb'] }] },
    { ...multi, feeds: Array.from({ length: MAX_AUTHORIZED_FEEDS + 1 }, (_, i) => ({ feed_id: `0000000${i}-1111-4111-8111-111111111111`, source_prefixes: ['www.ssb.no/'] })) },
    { ...multi, authorization_mode: 'any_feed' }, { ...base, feeds: f },                    // list without a mode
    { ...legacy, feeds: f }, { ...legacy, authorization_mode: 'legacy_single_feed', feeds: f }, // two sources of authorisation
    { ...legacy, authorization_mode: 'multi_feed' }, { ...legacy, allowed_feed_id: null }, { ...legacy, source_prefixes: [] },
    { ...multi, active: 'true' }, { ...multi, content_profile: 'long' }];
  for (const raw of bad) expect(parsePilotScope(raw)).toBeNull();
});
test('more feeds never raise the shared publication limit', () => {
  expect(parsePilotScope({ ...multi, max_published_per_24h: PILOT_LIMITS.maxPublishedPer24h + 1 })).toBeNull();
  expect(parsePilotScope(multi)!.maxPublishedPer24h).toBe(1);
  expect(PILOT_LIMITS).toMatchObject({ maxAttemptsPerRun: 1, maxAttemptsPer24h: 2, maxAttemptsPerPilot: 14, maxPilotDays: 7, maxProviderCallsPerAttempt: 1, maxBudgetCredits: 2 });
});
test('a scope that changes during a run is detected, including an added feed or prefix', () => {
  const start = parsePilotScope(multi)!;
  expect(scopeChanged(start, parsePilotScope({ ...multi, feeds: [...multi.feeds].reverse() }))).toBe(false);
  expect(scopeChanged(start, parsePilotScope({ ...multi, feeds: [...multi.feeds, { feed_id: OTHER, source_prefixes: ['www.ecb.europa.eu/'] }] }))).toBe(true);
  expect(scopeChanged(start, parsePilotScope({ ...multi, feeds: [multi.feeds[0], { feed_id: SSB, source_prefixes: ['www.ssb.no/', 'www.ecb.europa.eu/'] }] }))).toBe(true);
  expect(scopeChanged(start, parsePilotScope(legacy))).toBe(true);
  expect(scopeChanged(start, null)).toBe(true);
});

import { readFileSync as readSource } from 'node:fs';
import { pilotFeedItemLimit, DEFAULT_FEED_ITEMS } from '../supabase/functions/fetch-and-process-feeds/pilot-controls.ts';

test('only SSB is read deeper on a pilot run; every other or unknown host keeps the default', () => {
  expect(pilotFeedItemLimit('ssb.no')).toBe(20);
  expect(pilotFeedItemLimit('norges-bank.no')).toBe(DEFAULT_FEED_ITEMS);
  expect(pilotFeedItemLimit(null)).toBe(DEFAULT_FEED_ITEMS);
  expect(pilotFeedItemLimit('constructor')).toBe(DEFAULT_FEED_ITEMS);
  expect(20 + DEFAULT_FEED_ITEMS * 4).toBeLessThanOrEqual(40);
});

test('the run re-reads the pilot scope before both reservation paths and stops on any change', () => {
  const index = readSource('supabase/functions/fetch-and-process-feeds/index.ts', 'utf8');
  expect(index.match(/scopeStillAuthorised\(\)/g)?.length).toBe(2);
  expect(index.match(/pilotStop = 'pilot_scope_changed'/g)?.length).toBe(2);
  expect(index).toContain('current.active && !scopeChanged(pilotScope, current)');
});

test('the database accepts a feed only from the single feed or the explicit list, never both', () => {
  const sql = readSource('docs/migrations/2026-12-25-editorial-pilot-feeds.sql', 'utf8');
  expect(sql).toContain("RAISE EXCEPTION 'feed_authorization_ambiguous'");
  expect(sql).toContain('WHERE pf.pilot_id = _pilot_id AND pf.feed_id = _feed_id');
  expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
  expect(sql).not.toContain('CREATE POLICY');
  expect(sql).not.toMatch(/interval '24 hours'\) >= [3-9]/); // rolling limits are not raised
});

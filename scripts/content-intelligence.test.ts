import { test, expect } from 'bun:test';
import { STRATEGIC_WEIGHTS, rankOpportunity, publicationEligibility, prepareDiscoveryBatch, normalizePopularity, signalFreshness, collectHackerNews, type Signal, type Gates } from '../src/lib/contentIntelligence';
const now = '2026-12-25T13:00:00Z';
const signal = (id = '1', value: number | null = 50): Signal => ({source:'hacker_news',sourceId:id,value,observedAt:now,eventAt:now,evidenceUrl:`https://news.ycombinator.com/item?id=${id}`,targetUrl:`https://example.org/${id}`,market:'GLOBAL',window:'cumulative',limitations:'Not Norwegian demand'});
const gates: Gates = {evidence:true, rights:true, identity:true, readerValue:true, duplicates:true, authorization:true, editorialSafety:true, budget:true};
test('exact owner weights and full scoring', () => {
 expect(Object.values(STRATEGIC_WEIGHTS)).toEqual([20,20,15,15,10,10,10]);
 expect(rankOpportunity({popularity:100,norwegianRelevance:50,norwegianGap:20,freshness:80,originalValue:90,authority:30,commercialRelevance:40}, 60).observedScore).toBe(61);
});
test('unknown inputs do not redistribute weights; confidence independent', () => {
 expect(rankOpportunity({popularity:100}, 12)).toEqual({observedScore:20,assessedWeight:20,possibleRange:[20,100],evidenceConfidence:12,comparableAsComplete:false});
 expect(rankOpportunity({},null).assessedWeight).toBe(0);
 expect(rankOpportunity({popularity:NaN,authority:101},Infinity).evidenceConfidence).toBeNull();
});
for (const key of Object.keys(gates) as (keyof Gates)[]) test(`high score cannot override ${key}`, () => {
 expect(rankOpportunity({popularity:100},100).observedScore).toBe(20);
 expect(publicationEligibility({...gates,[key]:false},false).blockers).toContain(key);
 expect(publicationEligibility({...gates,[key]:null},false).status).toBe('BLOCKED');
});
test('discovery source never grants publication', () => expect(publicationEligibility(gates,true).status).toBe('BLOCKED'));
test('same source and period only; duplicate observations cannot skew percentile', () => {
 const s = signal('1',50), other = signal('2',100);
 expect(normalizePopularity(s,[s,other,s])).toBe(0);
 expect(normalizePopularity(s,[s,{...other,source:'github'}])).toBeNull();
 expect(normalizePopularity(s,[s,{...other,window:'different'}])).toBeNull();
 expect(normalizePopularity(signal('3',null),[s,other])).toBeNull();
});
test('old and absent event timestamps are not fresh', () => {
 expect(signalFreshness({...signal(),eventAt:'2026-12-01T00:00:00Z'},now)).toBe('STALE');
 expect(signalFreshness({...signal(),eventAt:null},now)).toBe('UNKNOWN');
});
test('bounded duplicate-free research payload; no inferred demand or writes', () => {
 const s = signal();
 const result = prepareDiscoveryBatch([s,{...s,targetUrl:s.targetUrl+'?utm_source=hn'},signal('2'),signal('3')],[],now);
 expect(result.rows).toHaveLength(2); expect(result.rejected[0]?.reason).toBe('duplicate'); expect(result.truncated).toBe(1);
 expect(result.rows[0]?.status).toBe('research'); expect(result.rows[0]?.opportunity_score).toBeNull();
 expect(result.aiCalls).toBe(0); expect(result.writes).toBe(0);
 expect(prepareDiscoveryBatch([s],[s.targetUrl],now).rows).toHaveLength(0);
});
test('collector reads only three explicit official IDs without AI or target fetches', async () => {
 const urls: string[] = [];
 const fake = (async (url: string | URL | Request) => {urls.push(String(url)); const id = Number(String(url).match(/item\/(\d+)/)?.[1]); return Response.json({id,type:'story',score:12,time:1798200000,url:'https://example.org/'+id});}) as typeof fetch;
 const signals = await collectHackerNews([1,1,2,3,4],now,fake);
 expect(signals).toHaveLength(3); expect(urls).toEqual([1,2,3].map(id=>`https://hacker-news.firebaseio.com/v0/item/${id}.json`));
 expect(signals[0]?.value).toBe(12); expect(signals[0]?.eventAt).toBeNull(); expect(signals[0]?.submissionAt).not.toBeNull();
});
test('failed observation stops without retries', async () => {
 let calls=0;
 const fake = (async () => {calls++;return new Response('',{status:429});}) as typeof fetch;
 await expect(collectHackerNews([1,2],now,fake)).rejects.toThrow('HTTP 429'); expect(calls).toBe(1);
});

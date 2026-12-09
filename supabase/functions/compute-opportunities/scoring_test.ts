import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  mergeWithExisting, scoreCandidate, slugCovers, visibilityByContentId, type Candidate, type ExistingRow,
} from "./scoring.ts";
import { fetchAllPages, must, QueryFailed } from "../_shared/must.ts";

const AT = "2026-12-09T12:00:00.000Z";
const topic = (over: Partial<Candidate> = {}): Candidate => ({
  kind: "topic", id: "t1", name: "Bitcoin", slug: "bitcoin", classification: "Krypto & Trading",
  trending_score: 40, velocity_score: 2, momentum_score: 3, items_last_7d: 9, items_last_30d: 20,
  hasKnowledge: false, hasGuide: false, hasComparison: false, visibility: null, ...over,
});

Deno.test("search demand, volume, difficulty, CPC and competition are never estimated", () => {
  const row = scoreCandidate(topic(), AT);
  assertEquals(row.search_demand_score, null);
  assertEquals(row.search_volume, null);
  assertEquals(row.keyword_difficulty, null);
  assertEquals(row.cpc_value, null);
  assertEquals(row.competition_score, null);
  assertEquals(row.metadata.evidence.search_demand.basis, "unknown");
  assertEquals(row.metadata.evidence.external_popularity.basis, "unknown");
  assertEquals(row.metadata.evidence.commercial_outcome.basis, "unknown");
});

Deno.test("internal article frequency does not move the score through a demand component", () => {
  const quiet = scoreCandidate(topic({ trending_score: 0, items_last_7d: 0 }), AT);
  const busy = scoreCandidate(topic({ trending_score: 90, items_last_7d: 50 }), AT);
  assertEquals(quiet.opportunity_score, busy.opportunity_score);
  assertEquals(busy.metadata.evidence.internal_signals.basis, "internal_signal");
  assertEquals(busy.metadata.score.excluded, ["search_demand"]);
});

Deno.test("Search Console data is recorded as first-party visibility, not demand", () => {
  const visibility = { url: "https://marketrends.no/topic/bitcoin", impressions_28d: 120, clicks_28d: 4, avg_position: 11.5, days_with_data: 20, observed_through: "2026-12-06" };
  const without = scoreCandidate(topic(), AT);
  const withGsc = scoreCandidate(topic({ visibility }), AT);
  assertEquals(withGsc.metadata.evidence.first_party_visibility.basis, "measured_first_party");
  assertEquals(withGsc.search_demand_score, null);
  assertEquals(withGsc.opportunity_score, without.opportunity_score);
  assertEquals(withGsc.metadata.score.evidence_level, "internal_plus_first_party_visibility");
  assertEquals(without.metadata.evidence.first_party_visibility.basis, "unknown");
});

Deno.test("commercial weight is labelled an editorial prior", () => {
  const row = scoreCandidate(topic(), AT);
  assertEquals(row.commercial_score, 85);
  assertEquals(row.metadata.evidence.commercial_intent.basis, "editorial_prior");
  const entity = scoreCandidate(topic({ kind: "entity", classification: "company" }), AT);
  assertEquals(entity.commercial_score, 60);
  assertEquals(entity.entity_id, "t1");
  assertEquals(entity.topic_id, null);
});

Deno.test("refresh preserves workflow state and never drops existing rows", () => {
  const existing: ExistingRow[] = [
    { id: "keep-1", source: "topics", topic_id: "t1", entity_id: null, status: "done", notes: "manual note", created_at: "2026-11-01T00:00:00Z", metadata: { execution: { id: "x1", state: "completed" } } },
    { id: "old-2", source: "topics", topic_id: "gone", entity_id: null, status: "dismissed", notes: null, created_at: "2026-11-01T00:00:00Z", metadata: {} },
  ];
  const scored = [scoreCandidate(topic(), AT), scoreCandidate(topic({ id: "t2", name: "Ethereum", slug: "ethereum" }), AT)];
  const m = mergeWithExisting(scored, existing, AT, () => "new-id");
  assertEquals([m.created, m.updated, m.notRefreshed], [1, 1, 1]);
  const kept = m.rows.find((r) => r.id === "keep-1")!;
  assertEquals(kept.status, "done");
  assertEquals(kept.notes, "manual note");
  assertEquals(kept.created_at, "2026-11-01T00:00:00Z");
  assertEquals((kept.metadata as Record<string, unknown>)["execution"], { id: "x1", state: "completed" });
  assert("evidence" in kept.metadata);
  const fresh = m.rows.find((r) => r.id === "new-id")!;
  assertEquals(fresh.status, "new");
  // the untouched row is simply not in the payload: nothing deletes it
  assertEquals(m.rows.some((r) => r.id === "old-2"), false);
});

Deno.test("refresh is idempotent", () => {
  const scored = [scoreCandidate(topic(), AT)];
  const first = mergeWithExisting(scored, [], AT, () => "id-1");
  const again = mergeWithExisting(scored, first.rows as unknown as ExistingRow[], AT, () => "id-2");
  assertEquals([again.created, again.updated], [0, 1]);
  assertEquals(again.rows[0]!.id, "id-1");
});

Deno.test("every upsert row has the same keys", () => {
  const scored = [scoreCandidate(topic(), AT), scoreCandidate(topic({ kind: "entity", id: "e1", classification: "company" }), AT)];
  const m = mergeWithExisting(scored, [], AT, () => crypto.randomUUID());
  const keys = m.rows.map((r) => Object.keys(r).sort().join(","));
  assertEquals(new Set(keys).size, 1);
});

Deno.test("hub visibility is keyed by content id", () => {
  const map = visibilityByContentId([
    { canonical_url: "https://marketrends.no/topic/bitcoin", mapping: { content_id: "t1" }, metrics: { last_seen: "2026-12-02", w28: { clicks: 0, impressions: 9, position: 21.888, days: 6 } } },
    { canonical_url: "https://marketrends.no/x", mapping: {}, metrics: {} },
  ]);
  assertEquals(map.size, 1);
  assertEquals(map.get("t1"), { url: "https://marketrends.no/topic/bitcoin", impressions_28d: 9, clicks_28d: 0, avg_position: 21.89, days_with_data: 6, observed_through: "2026-12-02" });
});

Deno.test("slug coverage matches whole segments only", () => {
  assert(slugCovers(["guide-til-bitcoin"], "bitcoin"));
  assert(slugCovers(["bitcoin-vs-ethereum"], "bitcoin"));
  assertEquals(slugCovers(["bitcoincash-guide"], "bitcoin"), false);
});

Deno.test("a failed read stops processing", () => {
  assertThrows(() => must({ data: null, error: { message: "column topics.category does not exist" } }, "read topics"), QueryFailed, "read topics");
  assertEquals(must({ data: [], error: null }, "read topics"), []);
});

Deno.test("pagination reads the whole table and fails closed", async () => {
  const all = Array.from({ length: 2300 }, (_, i) => i);
  const pages = await fetchAllPages((from, to) => Promise.resolve({ data: all.slice(from, to + 1), error: null }), "articles");
  assertEquals(pages.length, 2300);
  let threw = false;
  try { await fetchAllPages((from, to) => Promise.resolve(from >= 1000 ? { data: null, error: { message: "timeout" } } : { data: all.slice(from, to + 1), error: null }), "articles"); }
  catch (e) { threw = e instanceof QueryFailed; }
  assert(threw);
  threw = false;
  try { await fetchAllPages((from, to) => Promise.resolve({ data: all.slice(from, to + 1), error: null }), "articles", 1000, 2); }
  catch (e) { threw = e instanceof QueryFailed; }
  assert(threw);
});

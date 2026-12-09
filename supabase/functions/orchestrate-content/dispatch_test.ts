import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  classifyResponse, endpointFor, runDispatch, STATUS_FOR_STATE,
  type CallResult, type DispatchDeps, type Execution, type Opportunity,
} from "./dispatch.ts";
import { contractBody, parseOpportunityRef } from "../_shared/opportunity-contract.ts";

const OPP = "11111111-1111-4111-8111-111111111111";
const TOPIC = "22222222-2222-4222-8222-222222222222";
const EXEC = "33333333-3333-4333-8333-333333333333";
const expected = { opportunity_id: OPP, execution_id: EXEC };
const reply = (outcome: string, extra: Record<string, unknown> = {}) =>
  ({ ok: outcome !== "failed" && outcome !== "unsupported", opportunity_id: OPP, execution_id: EXEC, outcome, ...extra });

const opp = (over: Partial<Opportunity> = {}): Opportunity => ({
  id: OPP, keyword: "Stablecoin", topic_id: TOPIC, entity_id: null, category: "Krypto & Trading",
  recommended_content_type: "Knowledge Page", opportunity_score: 70, metadata: { evidence: { kept: true } }, ...over,
});

/** In-memory opportunities table with the same conditional-claim semantics as the real one. */
function harness(rows: Opportunity[], respond: (payload: any) => CallResult | Promise<CallResult>) {
  const status = new Map(rows.map((r) => [r.id, "new"]));
  const stored = new Map<string, Record<string, unknown>>(rows.map((r) => [r.id, r.metadata ?? {}]));
  const calls: any[] = [];
  let n = 0;
  const deps: DispatchDeps = {
    listCandidates: (limit) => Promise.resolve(rows.filter((r) => status.get(r.id) === "new").slice(0, limit)),
    claim: (o, execution) => {
      if (status.get(o.id) !== "new") return Promise.resolve(false);
      status.set(o.id, STATUS_FOR_STATE.requested);
      stored.set(o.id, { ...(o.metadata ?? {}), execution });
      return Promise.resolve(true);
    },
    record: (o, execution) => {
      status.set(o.id, STATUS_FOR_STATE[execution.state]);
      stored.set(o.id, { ...(o.metadata ?? {}), execution });
      return Promise.resolve();
    },
    call: async (endpoint, payload) => { calls.push({ endpoint, payload }); return await respond(payload); },
    newId: () => (n++ === 0 ? EXEC : crypto.randomUUID()),
    now: () => "2026-12-09T12:00:00.000Z",
    pause: () => Promise.resolve(),
  };
  return { deps, status, stored, calls };
}
const run = (deps: DispatchDeps, dryRun = false) => runDispatch(deps, { dryRun, limit: 3, runId: "run-1" });

Deno.test("dry run is the plan only: no claim, no generator call, no status change", async () => {
  const h = harness([opp()], () => { throw new Error("must not be called"); });
  const r = await run(h.deps, true);
  assertEquals(r.items[0]!.state, "planned");
  assertEquals(h.calls.length, 0);
  assertEquals(h.status.get(OPP), "new");
});

Deno.test("a verified completion records done, the slug and the execution id", async () => {
  const h = harness([opp()], () => ({ status: 200, body: reply("completed", { slug: "hva-er-stablecoin" }) }));
  const r = await run(h.deps);
  assertEquals(h.status.get(OPP), "done");
  const execution = h.stored.get(OPP)!["execution"] as Execution;
  assertEquals([execution.id, execution.state, execution.slug, execution.run_id], [EXEC, "completed", "hva-er-stablecoin", "run-1"]);
  // the opportunity id and execution id reach the generator
  assertEquals(h.calls[0]!.payload.opportunity, { id: OPP, execution_id: EXEC, topic_id: TOPIC, entity_id: null, keyword: "Stablecoin" });
  assertEquals(h.calls[0]!.payload.limit, 1);
  // scoring provenance written earlier survives
  assertEquals(h.stored.get(OPP)!["evidence"], { kept: true });
  assertEquals(r.run_status, "success");
});

Deno.test("a generator error is failed, never in progress", async () => {
  const h = harness([opp()], () => ({ status: 500, body: reply("failed", { error: "AI 402" }) }));
  const r = await run(h.deps);
  assertEquals(h.status.get(OPP), "failed");
  assertEquals(r.run_status, "partial");
  assertEquals(r.items[0]!.reason, "AI 402");
});

Deno.test("a refused request (401/404) is failed", async () => {
  for (const status of [401, 404]) {
    const h = harness([opp()], () => ({ status, body: { error: "nope" } }));
    await run(h.deps);
    assertEquals(h.status.get(OPP), "failed");
  }
});

Deno.test("a network error or timeout is uncertain", async () => {
  const h = harness([opp()], () => { throw new Error("signal timed out"); });
  const r = await run(h.deps);
  assertEquals(h.status.get(OPP), "uncertain");
  assertEquals(r.counts["uncertain"], 1);
});

Deno.test("HTTP 200 without the contract reply is uncertain, not success", async () => {
  // what the previous generator version answers
  const h = harness([opp()], () => ({ status: 200, body: { generated: 5, errors: 0 } }));
  await run(h.deps);
  assertEquals(h.status.get(OPP), "uncertain");
});

Deno.test("a reply for another execution is uncertain", () => {
  const v = classifyResponse({ status: 200, body: { ...reply("completed", { slug: "x" }), execution_id: "other" } }, expected);
  assertEquals(v.state, "uncertain");
});

Deno.test("completion without a slug is uncertain", () => {
  assertEquals(classifyResponse({ status: 200, body: reply("completed") }, expected).state, "uncertain");
});

Deno.test("guard refusal is blocked; accepted is in progress", () => {
  assertEquals(classifyResponse({ status: 200, body: reply("blocked", { reason: "SKIP_DUPLICATE" }) }, expected).state, "blocked");
  assertEquals(classifyResponse({ status: 202, body: reply("accepted") }, expected).state, "accepted");
  assertEquals(STATUS_FOR_STATE.accepted, "in_progress");
  assertEquals(classifyResponse({ status: 422, body: reply("unsupported") }, expected).state, "failed");
});

Deno.test("uncertain and failed work is not retried on the next run", async () => {
  const h = harness([opp()], () => { throw new Error("connection reset"); });
  await run(h.deps);
  const second = await run(h.deps);
  assertEquals(second.items.length, 0);
  assertEquals(h.calls.length, 1);
});

Deno.test("replay: a row another run already claimed is not sent again", async () => {
  const h = harness([opp()], () => ({ status: 200, body: reply("completed", { slug: "s" }) }));
  const stale = { ...h.deps, listCandidates: () => Promise.resolve([opp()]) };
  await run(stale);
  const again = await run(stale);
  assertEquals(again.items[0]!.state, "already_claimed");
  assertEquals(h.calls.length, 1);
  assertEquals(h.status.get(OPP), "done");
});

Deno.test("partial completion: each opportunity gets its own verified state", async () => {
  const ids = [OPP, "44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555"];
  const rows = ids.map((id) => opp({ id }));
  let i = 0;
  const h = harness(rows, (payload) => {
    const o = payload.opportunity;
    const mine = (outcome: string, extra = {}) => ({ ok: outcome === "completed", opportunity_id: o.id, execution_id: o.execution_id, outcome, ...extra });
    i++;
    if (i === 1) return { status: 200, body: mine("completed", { slug: "a" }) };
    if (i === 2) return { status: 500, body: mine("failed", { error: "db" }) };
    throw new Error("timeout");
  });
  const r = await run(h.deps);
  assertEquals(ids.map((id) => h.status.get(id)), ["done", "failed", "uncertain"]);
  assertEquals(r.run_status, "partial");
  assertEquals(r.counts, { completed: 1, failed: 1, uncertain: 1 });
});

Deno.test("a failed status write stops the run and leaves the claim as evidence", async () => {
  const h = harness([opp()], () => ({ status: 200, body: reply("completed", { slug: "s" }) }));
  const broken = { ...h.deps, record: () => Promise.reject(new Error("record execution: timeout")) };
  let threw = false;
  try { await run(broken); } catch { threw = true; }
  assert(threw);
  assertEquals(h.status.get(OPP), "dispatching");
  assertEquals((h.stored.get(OPP)!["execution"] as Execution).id, EXEC);
});

Deno.test("only opportunities a generator can actually target are dispatched", async () => {
  assertEquals(endpointFor({ recommended_content_type: "Knowledge Page", topic_id: TOPIC }), "generate-knowledge-pages");
  assertEquals(endpointFor({ recommended_content_type: "Knowledge Page", topic_id: null }), null);
  assertEquals(endpointFor({ recommended_content_type: "Guide", topic_id: TOPIC }), null);
  assertEquals(endpointFor({ recommended_content_type: "Comparison Page", topic_id: TOPIC }), null);
  const h = harness([opp({ recommended_content_type: "Guide" })], () => { throw new Error("must not be called"); });
  await run(h.deps);
  assertEquals(h.status.get(OPP), "new");
  assertEquals(h.calls.length, 0);
});

Deno.test("generator contract: ids are validated and echoed", () => {
  assertEquals(parseOpportunityRef(undefined), null);
  assertEquals(parseOpportunityRef({ id: "x", execution_id: EXEC }), "invalid");
  const ref = parseOpportunityRef({ id: OPP, execution_id: EXEC, topic_id: TOPIC });
  assert(ref && ref !== "invalid");
  const body = contractBody(ref, "completed", { slug: "hva-er-x" });
  assertEquals(classifyResponse({ status: 200, body }, expected).state, "completed");
  assertEquals(contractBody(ref, "failed").ok, false);
});

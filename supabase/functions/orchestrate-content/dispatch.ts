// Dispatch state machine for orchestrate-content. No I/O of its own: the
// database and the generator call are injected, so every transition is testable.
//
// An opportunity leaves "new" only through a claim that records a persistent
// execution id. Its next status is set from what the generator verifiably
// reported. A request whose result cannot be verified becomes "uncertain" and
// stays there: only "new" rows are ever picked up, so nothing is retried or
// generated twice without a person deciding to.
import { GENERATOR_OUTCOMES, type GeneratorOutcome } from "../_shared/opportunity-contract.ts";

export type ExecutionState = "requested" | "accepted" | "completed" | "blocked" | "failed" | "uncertain";

/** opportunities.status for each execution state. */
export const STATUS_FOR_STATE: Record<ExecutionState, string> = {
  requested: "dispatching",
  accepted: "in_progress",
  completed: "done",
  blocked: "blocked",
  failed: "failed",
  uncertain: "uncertain",
};

export type Opportunity = {
  id: string;
  keyword: string | null;
  topic_id: string | null;
  entity_id: string | null;
  category: string | null;
  recommended_content_type: string | null;
  opportunity_score: number | null;
  metadata: Record<string, unknown> | null;
};

export type Execution = {
  id: string;
  run_id: string | null;
  endpoint: string;
  state: ExecutionState;
  requested_at: string;
  finished_at?: string;
  http_status?: number | null;
  outcome?: string | null;
  slug?: string | null;
  reason?: string;
};

/**
 * Which generator can act on an opportunity. Only the knowledge-page generator
 * can target a subject today, and only a topic. The guide and comparison
 * generators work from fixed seed lists and would write unrelated pages.
 */
export function endpointFor(o: Pick<Opportunity, "recommended_content_type" | "topic_id">): string | null {
  if (o.recommended_content_type === "Knowledge Page" && o.topic_id) return "generate-knowledge-pages";
  return null;
}

export type CallResult = { status: number; body: unknown };

/** Decides the execution state from the generator's reply. Evidence, not hope. */
export function classifyResponse(
  result: CallResult | { threw: string },
  expected: { opportunity_id: string; execution_id: string },
): { state: ExecutionState; reason: string; outcome: string | null; slug: string | null; http_status: number | null } {
  if ("threw" in result) {
    return { state: "uncertain", reason: `no response: ${result.threw}`, outcome: null, slug: null, http_status: null };
  }
  const { status } = result;
  const body = (result.body && typeof result.body === "object" ? result.body : {}) as Record<string, unknown>;
  const outcome = typeof body["outcome"] === "string" ? body["outcome"] as string : null;
  const slug = typeof body["slug"] === "string" && body["slug"] ? body["slug"] as string : null;
  const echoes = body["opportunity_id"] === expected.opportunity_id && body["execution_id"] === expected.execution_id;
  const known = outcome !== null && (GENERATOR_OUTCOMES as readonly string[]).includes(outcome);
  const base = { outcome, slug, http_status: status };

  // The request was refused before any generator code could run.
  if ([400, 401, 403, 404, 405].includes(status) && !echoes) {
    return { ...base, state: "failed", reason: `generator refused the request (HTTP ${status})` };
  }
  // Anything that does not echo both ids and name a known outcome proves nothing
  // about what the generator did, whatever the status code says.
  if (!echoes || !known) {
    return { ...base, state: "uncertain", reason: `HTTP ${status} without a valid contract reply` };
  }
  const ok = status >= 200 && status < 300;
  switch (outcome as GeneratorOutcome) {
    case "completed":
      if (ok && body["ok"] === true && slug) return { ...base, state: "completed", reason: "generator reported the page written" };
      return { ...base, state: "uncertain", reason: "completion reported without a page slug or success status" };
    case "accepted":
      return ok ? { ...base, state: "accepted", reason: "generator accepted the work" }
        : { ...base, state: "uncertain", reason: `accepted with HTTP ${status}` };
    case "blocked":
      return { ...base, state: "blocked", reason: String(body["reason"] ?? "duplicate guard refused") };
    case "not_applicable":
    case "unsupported":
    case "failed":
      return { ...base, state: "failed", reason: String(body["reason"] ?? body["error"] ?? outcome) };
  }
}

export type DispatchDeps = {
  listCandidates(limit: number): Promise<Opportunity[]>;
  /** Conditional update from status "new". False when another run got there first. */
  claim(o: Opportunity, execution: Execution): Promise<boolean>;
  record(o: Opportunity, execution: Execution): Promise<void>;
  call(endpoint: string, payload: unknown): Promise<CallResult>;
  newId(): string;
  now(): string;
  pause(): Promise<void>;
};

export type DispatchItem = {
  id: string; keyword: string | null; type: string | null; endpoint: string | null;
  execution_id?: string; state?: ExecutionState | "planned" | "already_claimed"; status?: string; reason?: string; slug?: string | null;
};

export async function runDispatch(deps: DispatchDeps, opts: { dryRun: boolean; limit: number; runId: string | null }) {
  const candidates = await deps.listCandidates(opts.limit);
  const items: DispatchItem[] = [];
  const counts: Record<string, number> = {};
  const bump = (k: string) => { counts[k] = (counts[k] ?? 0) + 1; };

  for (const o of candidates) {
    const endpoint = endpointFor(o);
    const item: DispatchItem = { id: o.id, keyword: o.keyword, type: o.recommended_content_type, endpoint };
    if (!endpoint) { items.push({ ...item, state: "planned", reason: "no generator can target this opportunity" }); continue; }
    if (opts.dryRun) { items.push({ ...item, state: "planned" }); bump("planned"); continue; }

    const execution: Execution = {
      id: deps.newId(), run_id: opts.runId, endpoint, state: "requested", requested_at: deps.now(),
    };
    if (!(await deps.claim(o, execution))) {
      items.push({ ...item, state: "already_claimed" }); bump("already_claimed"); continue;
    }

    let result: CallResult | { threw: string };
    try {
      result = await deps.call(endpoint, {
        limit: 1,
        opportunity: { id: o.id, execution_id: execution.id, topic_id: o.topic_id, entity_id: o.entity_id, keyword: o.keyword },
      });
    } catch (e) {
      result = { threw: e instanceof Error ? e.message : String(e) };
    }
    const verdict = classifyResponse(result, { opportunity_id: o.id, execution_id: execution.id });
    const final: Execution = {
      ...execution, state: verdict.state, finished_at: deps.now(), http_status: verdict.http_status,
      outcome: verdict.outcome, slug: verdict.slug, reason: verdict.reason,
    };
    // If this write fails the row stays "dispatching" with its execution id,
    // which is itself an uncertain state that no run will pick up again.
    await deps.record(o, final);
    items.push({ ...item, execution_id: execution.id, state: verdict.state, status: STATUS_FOR_STATE[verdict.state], reason: verdict.reason, slug: verdict.slug });
    bump(verdict.state);
    await deps.pause();
  }

  const troubled = (counts["failed"] ?? 0) + (counts["uncertain"] ?? 0);
  return { dry_run: opts.dryRun, items, counts, run_status: troubled ? "partial" as const : "success" as const };
}

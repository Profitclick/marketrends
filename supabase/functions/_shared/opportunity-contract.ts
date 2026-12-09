// Contract between orchestrate-content and the evergreen generators.
// The orchestrator sends an opportunity reference; a generator that acts on it
// must echo both ids and state exactly one outcome. Anything else is treated as
// an uncertain execution by the orchestrator and is never retried automatically.

export type OpportunityRef = {
  id: string;
  execution_id: string;
  topic_id: string | null;
  entity_id: string | null;
  keyword: string | null;
};

/** What a generator may report for a targeted request. */
export type GeneratorOutcome =
  | "completed" // the page was written; `slug` names it
  | "accepted" // work continues after the response
  | "blocked" // the duplicate guard refused; nothing was generated
  | "not_applicable" // the subject does not qualify; nothing was generated
  | "unsupported" // this generator cannot target an opportunity; nothing was generated
  | "failed"; // generation or persistence failed; nothing was written

export const GENERATOR_OUTCOMES: readonly GeneratorOutcome[] =
  ["completed", "accepted", "blocked", "not_applicable", "unsupported", "failed"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);

/** null = no opportunity in the request; "invalid" = present but malformed. */
export function parseOpportunityRef(v: unknown): OpportunityRef | null | "invalid" {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object") return "invalid";
  const o = v as Record<string, unknown>;
  const id = str(o["id"]), executionId = str(o["execution_id"]);
  if (!id || !executionId || !UUID.test(id) || !UUID.test(executionId)) return "invalid";
  const topicId = str(o["topic_id"]), entityId = str(o["entity_id"]);
  if ((topicId && !UUID.test(topicId)) || (entityId && !UUID.test(entityId))) return "invalid";
  return { id, execution_id: executionId, topic_id: topicId, entity_id: entityId, keyword: str(o["keyword"]) };
}

export function contractBody(ref: OpportunityRef, outcome: GeneratorOutcome, extra: Record<string, unknown> = {}) {
  return {
    ok: outcome !== "failed" && outcome !== "unsupported",
    opportunity_id: ref.id,
    execution_id: ref.execution_id,
    outcome,
    ...extra,
  };
}

export const HTTP_STATUS_FOR_OUTCOME: Record<GeneratorOutcome, number> = {
  completed: 200, accepted: 202, blocked: 200, not_applicable: 200, unsupported: 422, failed: 500,
};

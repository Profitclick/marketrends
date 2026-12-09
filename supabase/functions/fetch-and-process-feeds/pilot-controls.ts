// V1 autonomous news pilot: server-side switches, hard limits and the cost model.
// Pure functions only. Every switch is off unless the function environment sets
// it to the exact string "true"; a request body can never turn one on.
type Env = (name: string) => string | undefined;
const denoEnv: Env = (name) => Deno.env.get(name);

export const PILOT_ENV = {
  discovery: "EDITORIAL_DISCOVERY_ENABLED",
  generation: "EDITORIAL_GENERATION_ENABLED",
  autoPublish: "EDITORIAL_AUTOPUBLISH_ENABLED",
  kill: "EDITORIAL_PILOT_KILL_SWITCH",
} as const;

export function pilotSwitches(env: Env = denoEnv) {
  // Fail closed: any kill value other than unset, "" or "false" stops everything.
  const killValue = env(PILOT_ENV.kill);
  const killed = killValue !== undefined && killValue !== "" && killValue !== "false";
  const on = (name: string) => !killed && env(name) === "true";
  const generation = on(PILOT_ENV.generation);
  return {
    killed,
    discovery: on(PILOT_ENV.discovery),
    generation,
    // Publishing never outlives generation: it needs both switches.
    autoPublish: generation && on(PILOT_ENV.autoPublish),
  };
}

/** Maximums, not targets. The database ledger enforces the same numbers. */
export const PILOT_LIMITS = {
  maxPublishedPerRun: 1,
  maxPublishedPer24h: 2,
  maxAttemptsPerRun: 1,
  maxAttemptsPer24h: 2,
  maxAttemptsPerPilot: 14,
  maxPilotDays: 7,
  maxProviderCallsPerAttempt: 1, // no retries
  maxEvidenceChars: 6000,
  maxOutputTokens: 4096,
  maxBudgetCredits: 2,
} as const;

/**
 * Credits per token, read from the gateway model catalogue on 9 Dec 2026.
 * A model missing here has an unknown price, and an unknown price blocks generation.
 */
export const MODEL_PRICES: Readonly<Record<string, { input: number; output: number }>> = {
  "google/gemini-3.1-flash-lite": { input: 0.000001, output: 0.000006 },
  "google/gemini-3-flash-preview": { input: 0.000002, output: 0.000012 },
  "google/gemini-embedding-2": { input: 0.0000008, output: 0 },
};

export const PILOT_MODELS = {
  generation: "google/gemini-3.1-flash-lite",
  enrichment: "google/gemini-3-flash-preview",
  embedding: "google/gemini-embedding-2",
} as const;

export type CallEstimate = { model: string; inputTokens: number; outputTokens: number };

/** Worst-case credits for a list of calls; null when any price or size is unknown. */
export function worstCaseCredits(
  calls: readonly CallEstimate[],
  prices: Readonly<Record<string, { input: number; output: number }>> = MODEL_PRICES,
): number | null {
  if (calls.length === 0) return null;
  let total = 0;
  for (const call of calls) {
    const price = prices[call.model];
    if (!price || !Number.isFinite(call.inputTokens) || !Number.isFinite(call.outputTokens) ||
        call.inputTokens <= 0 || call.outputTokens < 0) return null;
    total += call.inputTokens * price.input + call.outputTokens * price.output;
  }
  return Number(total.toFixed(6));
}

/**
 * One attempt = one article generation, one duplicate-check embedding and one
 * enrichment call. Input ceilings assume one token per character, which
 * overstates the cost (real text runs 3–4 characters per token).
 */
export function attemptCostCeiling(promptChars: number, models: { generation: string; enrichment: string; embedding: string } = PILOT_MODELS): number | null {
  if (!Number.isFinite(promptChars) || promptChars <= 0) return null;
  const articleChars = PILOT_LIMITS.maxOutputTokens * 4;
  return worstCaseCredits([
    { model: models.generation, inputTokens: promptChars, outputTokens: PILOT_LIMITS.maxOutputTokens },
    { model: models.embedding, inputTokens: articleChars, outputTokens: 0 },
    { model: models.enrichment, inputTokens: articleChars + 4000, outputTokens: 2048 },
  ]);
}

export type LedgerState = {
  pilotAuthorized: boolean;
  pilotExpiresAt: string | null;
  killedAt: string | null;
  budgetCredits: number | null;
  spentCredits: number;
  attemptsLast24h: number;
  attemptsTotal: number;
  attemptsThisRun: number;
  attemptInFlight: boolean;
  candidateAlreadyProcessed: boolean;
};

/** Mirrors reserve_editorial_pilot_attempt so a run can stop before it calls the database. */
export function attemptBlockers(state: LedgerState, estimatedCredits: number | null, now: number): string[] {
  const reasons: string[] = [];
  const expires = state.pilotExpiresAt ? Date.parse(state.pilotExpiresAt) : NaN;
  if (!state.pilotAuthorized) reasons.push("pilot_not_authorized");
  if (state.killedAt) reasons.push("pilot_killed");
  if (!Number.isFinite(expires) || expires <= now) reasons.push("pilot_expired");
  if (estimatedCredits === null || !(estimatedCredits > 0)) reasons.push("unknown_cost");
  if (state.budgetCredits === null || !(state.budgetCredits > 0) || state.budgetCredits > PILOT_LIMITS.maxBudgetCredits) {
    reasons.push("budget_not_set");
  } else if (estimatedCredits !== null && state.spentCredits + estimatedCredits > state.budgetCredits) {
    reasons.push("pilot_budget_exhausted");
  }
  if (state.attemptInFlight) reasons.push("generation_in_progress");
  if (state.attemptsThisRun >= PILOT_LIMITS.maxAttemptsPerRun) reasons.push("run_attempt_limit");
  if (state.attemptsLast24h >= PILOT_LIMITS.maxAttemptsPer24h) reasons.push("daily_attempt_limit");
  if (state.attemptsTotal >= PILOT_LIMITS.maxAttemptsPerPilot) reasons.push("pilot_attempt_limit");
  if (state.candidateAlreadyProcessed) reasons.push("candidate_already_processed");
  return reasons;
}

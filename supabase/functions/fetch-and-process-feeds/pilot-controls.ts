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
  maxPublishedPer24h: 1,
  maxAttemptsPerRun: 1,
  maxAttemptsPer24h: 2,
  maxAttemptsPerPilot: 14,
  maxPilotDays: 7,
  maxProviderCallsPerAttempt: 1, // no retries
  maxEvidenceChars: 6000,
  maxOutputTokens: 4096,
  maxEmbeddingChars: 20000,      // the duplicate check clips its input to this length
  maxBudgetCredits: 2,
} as const;

/**
 * Where the prices below come from and how long they may be trusted. After validUntil the
 * cost is treated as unknown and generation is blocked until the catalogue is read again.
 */
export const PRICE_SHEET = {
  origin: "Lovable AI Gateway model catalogue (GET https://ai.gateway.lovable.dev/v1/models), pricing.input.text and pricing.output.text, first tier, standard service tier, cost_currency credits",
  readOn: "2026-12-09",
  validUntil: "2027-01-08",   // 30 days
} as const;

export function pricesValid(now: number): boolean {
  return Number.isFinite(now) && now >= Date.parse(`${PRICE_SHEET.readOn}T00:00:00Z`) && now < Date.parse(`${PRICE_SHEET.validUntil}T00:00:00Z`);
}

/** Credits per token. A model missing here has an unknown price, and an unknown price blocks generation. */
export const MODEL_PRICES: Readonly<Record<string, { input: number; output: number }>> = {
  "google/gemini-3.1-flash-lite": { input: 0.000001, output: 0.000006 },
  "openai/text-embedding-3-small": { input: 0.00000008, output: 0 },
};

/** Every provider call an attempt makes. AI enrichment is not one of them: the hourly deterministic pass covers the graph. */
export const PILOT_MODELS = {
  generation: "google/gemini-3.1-flash-lite",
  embedding: "openai/text-embedding-3-small", // the model the duplicate check and the stored vectors use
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
 * One attempt = one article generation and one duplicate-check embedding; nothing else calls
 * a provider. Input ceilings assume one token per character, which overstates the cost (real
 * text runs 3–4 characters per token). Null when a price is unknown or the price sheet has expired.
 */
export function attemptCostCeiling(promptChars: number, now: number, models: { generation: string; embedding: string } = PILOT_MODELS): number | null {
  if (!Number.isFinite(promptChars) || promptChars <= 0 || !pricesValid(now)) return null;
  return worstCaseCredits([
    { model: models.generation, inputTokens: promptChars, outputTokens: PILOT_LIMITS.maxOutputTokens },
    { model: models.embedding, inputTokens: PILOT_LIMITS.maxEmbeddingChars, outputTokens: 0 },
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

/** How a pilot names the feeds it may generate from. Anything else authorises nothing. */
export type PilotAuthorizationMode = "legacy_single_feed" | "multi_feed";
/** Ceiling on explicitly listed feeds in one pilot. More feeds never raise the attempt, publication or budget limits. */
export const MAX_AUTHORIZED_FEEDS = 5;

/** A pilot's persistent record as editorial_pilot_scope returns it. */
export type PilotScope = {
  active: boolean;
  mode: PilotAuthorizationMode;
  allowedFeedId: string | null;        // legacy mode only: the one rss_feeds row the pilot may generate from
  /** Every authorised feed id with the "host/path-prefix" list its own source pages must start with. */
  feeds: Readonly<Record<string, readonly string[]>>;
  sourcePrefixes: string[];            // union of all feeds' prefixes; never enough on its own
  maxPublishedPer24h: number;
  contentProfile: "standard" | "short_news";
};

const PREFIX = /^[a-z0-9-]+(\.[a-z0-9-]+)+\//;
const FEED_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const prefixList = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length > 0 && v.every((p) => typeof p === "string" && PREFIX.test(p)) ? (v as string[]) : null;

/**
 * Null for anything that is not a complete, well-formed record: an unreadable scope allows nothing.
 * - legacy_single_feed: exactly allowed_feed_id with source_prefixes; a feed list beside it is ambiguous.
 *   A record with neither authorization_mode nor feeds is the pre-migration shape and is read as legacy.
 * - multi_feed: only the feeds explicitly listed in `feeds`, each with its own prefixes. allowed_feed_id
 *   never adds a feed, and an empty, oversized, duplicated or malformed list authorises nothing.
 */
export function parsePilotScope(raw: unknown): PilotScope | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.active !== "boolean" ||
      !Number.isInteger(r.max_published_per_24h) || (r.max_published_per_24h as number) < 1 ||
      (r.max_published_per_24h as number) > PILOT_LIMITS.maxPublishedPer24h ||
      (r.content_profile !== "standard" && r.content_profile !== "short_news")) return null;
  const common = { active: r.active, maxPublishedPer24h: r.max_published_per_24h as number, contentProfile: r.content_profile as PilotScope["contentProfile"] };
  const hasFeeds = r.feeds !== undefined && r.feeds !== null;
  const mode = r.authorization_mode === undefined && !hasFeeds ? "legacy_single_feed" : r.authorization_mode;

  if (mode === "legacy_single_feed") {
    const prefixes = prefixList(r.source_prefixes);
    if (hasFeeds) return null; // two sources of authorisation: ambiguous
    if (typeof r.allowed_feed_id !== "string" || !FEED_ID.test(r.allowed_feed_id) || !prefixes) return null; // no feed, no pilot
    return { ...common, mode, allowedFeedId: r.allowed_feed_id, feeds: { [r.allowed_feed_id]: prefixes }, sourcePrefixes: prefixes };
  }
  if (mode === "multi_feed") {
    if (!Array.isArray(r.feeds) || r.feeds.length === 0 || r.feeds.length > MAX_AUTHORIZED_FEEDS) return null;
    const feeds: Record<string, readonly string[]> = {};
    for (const entry of r.feeds) {
      const e = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : null;
      const prefixes = e ? prefixList(e.source_prefixes) : null;
      if (!e || typeof e.feed_id !== "string" || !FEED_ID.test(e.feed_id) || !prefixes || e.feed_id in feeds) return null;
      feeds[e.feed_id] = prefixes;
    }
    return { ...common, mode, allowedFeedId: null, feeds, sourcePrefixes: [...new Set(Object.values(feeds).flat())] };
  }
  return null; // unknown or missing mode beside a feed list
}

/** True when a source key ("host/path", as discovery and the ledger build it) is inside the pilot's allowlist. */
export function inPilotScope(sourceKey: string | null, scope: PilotScope): boolean {
  if (!sourceKey) return false;
  const key = sourceKey.toLowerCase();
  return scope.sourcePrefixes.some((prefix) => key.startsWith(prefix));
}

const feedPrefixes = (feedId: string | null | undefined, scope: PilotScope): readonly string[] | null =>
  typeof feedId === "string" && Object.hasOwn(scope.feeds, feedId) ? scope.feeds[feedId] ?? null : null;

/**
 * True only for an explicitly authorised feed row whose host is one of that feed's own prefixes.
 * A host match alone never authorises a feed: a second feed on the same domain stays outside.
 */
export function feedInPilotScope(feedId: string | null | undefined, feedHost: string | null, scope: PilotScope): boolean {
  const prefixes = feedPrefixes(feedId, scope);
  return !!prefixes && !!feedHost && prefixes.some((prefix) => prefix.split("/")[0] === feedHost);
}

/** Why a candidate may not be reserved for this pilot, or null. Mirrors reserve_editorial_pilot_attempt. */
export function candidateScopeBlocker(feedId: string | null | undefined, sourceKey: string | null, scope: PilotScope | null): string | null {
  if (!scope) return "feed_authorization_missing";
  if (typeof feedId !== "string" || !feedId) return "feed_identity_missing";
  const prefixes = feedPrefixes(feedId, scope);
  if (!prefixes) return "feed_not_allowed";
  // The source page must sit under the prefixes of the feed it was observed in, not any feed's.
  const key = sourceKey?.toLowerCase();
  return key && prefixes.some((prefix) => key.startsWith(prefix)) ? null : "source_not_allowed";
}

/** True when a stored scope differs from the one a run started with: the run must stop, never widen. */
export function scopeChanged(before: PilotScope, after: PilotScope | null): boolean {
  const norm = (s: PilotScope) => JSON.stringify([s.active, s.mode, s.maxPublishedPer24h, s.contentProfile,
    Object.keys(s.feeds).sort().map((id) => [id, [...(s.feeds[id] ?? [])].sort()])]);
  return !after || norm(before) !== norm(after);
}

/** Identifies the deployed copy of this function; returned by the version probe. */
export const BUILD_ID = "multi-feed-2026-12-25";

/**
 * Items read from one feed on a scheduled pilot run. SSB lists many releases a day, so five would
 * hide most of them. More items never raise the attempt, publication or budget limits, and the
 * freshness rule still applies to every item.
 */
export const PILOT_FEED_ITEM_LIMITS: Readonly<Record<string, number>> = { "ssb.no": 20 };
export const DEFAULT_FEED_ITEMS = 5;
export function pilotFeedItemLimit(host: string | null | undefined): number {
  return typeof host === "string" && Object.hasOwn(PILOT_FEED_ITEM_LIMITS, host) ? PILOT_FEED_ITEM_LIMITS[host]! : DEFAULT_FEED_ITEMS;
}

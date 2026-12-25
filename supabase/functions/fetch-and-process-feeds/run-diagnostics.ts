// Per-feed diagnostics for the run journal: what each feed returned, how fresh it was and why its
// items did not qualify. Pure and deterministic; it reads nothing and decides nothing.
import { sourceKey } from "./discovery.ts";

export type FeedOutcome = { feed_id: string; name: string; status: number | null; error?: string };
export type DiagnosticItem = { feedId: string; link: string; pubDate: string };
export type DiagnosticCandidate = { sourceKey: string; reasons: readonly string[]; qualified: boolean };
export type DiagnosticEvidence = { source_key: string; reason: string | null };

export type FeedDiagnostic = {
  feed_id: string; name: string; http_status: number | null; error: string | null;
  state: "ok" | "empty" | "http_error" | "fetch_failed";
  items: number; dated_items: number;
  newest_item_at: string | null; newest_age_hours: number | null;
  // null means discovery did not run for this journal entry: unknown, never zero.
  qualified: number | null;
  rejected: Record<string, number> | null;
  evidence: Record<string, number> | null;
};

export type RunDiagnostics = {
  build: string; gate: string; discovery: "evaluated" | "not_evaluated";
  feeds_read: number; feeds_failed: number; feeds: FeedDiagnostic[];
};

const bump = (counts: Record<string, number>, key: string) => { counts[key] = (counts[key] ?? 0) + 1; };

export function runDiagnostics(input: {
  now: number; build: string; gate: string;
  feeds: readonly FeedOutcome[]; items: readonly DiagnosticItem[];
  candidates: readonly DiagnosticCandidate[] | null;
  evidence?: readonly DiagnosticEvidence[] | null;
}): RunDiagnostics {
  const byKey = input.candidates ? new Map(input.candidates.map(c => [c.sourceKey, c])) : null;
  const evidenceByKey = input.evidence ? new Map(input.evidence.map(e => [e.source_key, e.reason ?? "ok"])) : null;
  const seenKeys = new Set<string>();
  const feeds = input.feeds.map((feed): FeedDiagnostic => {
    const items = input.items.filter(item => item.feedId === feed.feed_id);
    const times = items.map(item => Date.parse(item.pubDate)).filter(Number.isFinite);
    const newest = times.length > 0 ? Math.max(...times) : null;
    const rejected: Record<string, number> = {};
    const evidence: Record<string, number> = {};
    let qualified = 0;
    for (const item of items) {
      const key = sourceKey(item.link);
      if (!key) { bump(rejected, "invalid_url"); continue; }
      if (seenKeys.has(key)) { bump(rejected, "repeated_url"); continue; }
      seenKeys.add(key);
      const candidate = byKey?.get(key);
      if (!candidate) { bump(rejected, "unregistered_source"); continue; }
      if (candidate.qualified) qualified++;
      else for (const reason of candidate.reasons) bump(rejected, reason);
      const outcome = evidenceByKey?.get(key);
      if (outcome) bump(evidence, outcome);
    }
    return {
      feed_id: feed.feed_id, name: feed.name, http_status: feed.status, error: feed.error ?? null,
      state: feed.status === null ? "fetch_failed" : feed.status !== 200 ? "http_error" : items.length === 0 ? "empty" : "ok",
      items: items.length, dated_items: times.length,
      newest_item_at: newest === null ? null : new Date(newest).toISOString(),
      newest_age_hours: newest === null ? null : Math.round((input.now - newest) / 360_000) / 10,
      qualified: byKey ? qualified : null,
      rejected: byKey ? rejected : null,
      evidence: evidenceByKey ? evidence : null,
    };
  });
  return {
    build: input.build, gate: input.gate, discovery: byKey ? "evaluated" : "not_evaluated",
    feeds_read: feeds.filter(feed => feed.http_status === 200).length,
    feeds_failed: feeds.filter(feed => feed.http_status !== 200).length,
    feeds,
  };
}

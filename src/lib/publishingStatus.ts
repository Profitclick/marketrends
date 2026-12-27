// Status rules for the admin card that shows news collection and publishing.
// A status is "confirmed" only when the run journal holds a run for the latest
// scheduled time; everything else is reported as unknown, never as healthy.

export type RunKind = "collection" | "publishing";

export interface ScheduledJob {
  kind: RunKind;
  name: string;
  schedule: string;
  active: boolean;
  last_fired_at: string | null;
}

export interface JournalRun {
  id: string;
  kind: RunKind;
  status: string;
  started_at: string;
  completed_at: string | null;
  published: number | null;
  failed: number | null;
  error: string | null;
  items_collected: number | null;
  ai_calls: number | null;
  generation_attempts: number | null;
  pilot_stop: string | null;
}

export interface PublishingWindow {
  starts_at: string;
  expires_at: string;
  max_published_per_24h: number | null;
}

export interface PublishingStatusData {
  generated_at: string;
  jobs: ScheduledJob[];
  publishing_window: PublishingWindow | null;
  runs: JournalRun[];
}

export type SectionState = "confirmed" | "failed" | "unknown" | "paused";

export interface SectionStatus {
  state: SectionState;
  reason: string;
  nextRun: Date | null;
  lastScheduled: Date | null;
  lastConfirmed: JournalRun | null;
}

const MINUTE_MS = 60_000;
// A run that has just fired may not be in the journal yet.
const RECORDING_GRACE_MS = 5 * MINUTE_MS;
const SEARCH_LIMIT_MINUTES = 8 * 24 * 60;

function parseField(field: string, min: number, max: number): Set<number> | null {
  const values = new Set<number>();
  for (const part of field.split(",")) {
    const step = /^\*\/(\d+)$/.exec(part);
    if (part === "*" || step) {
      const size = step ? Number(step[1]) : 1;
      if (!Number.isInteger(size) || size < 1) return null;
      for (let value = min; value <= max; value += size) values.add(value);
      continue;
    }
    if (!/^\d+$/.test(part)) return null;
    const value = Number(part);
    if (value < min || value > max) return null;
    values.add(value);
  }
  return values.size ? values : null;
}

/**
 * The nearest time a daily schedule fires, strictly after (direction 1) or at or
 * before (direction -1) `from`, in UTC. Returns null for any schedule it cannot
 * read with certainty (day, month or weekday limits, ranges, names).
 */
export function cronRun(schedule: string, from: Date, direction: 1 | -1): Date | null {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [minuteField, hourField, day, month, weekday] = fields;
  if (minuteField === undefined || hourField === undefined) return null;
  if (day !== "*" || month !== "*" || weekday !== "*") return null;
  const minutes = parseField(minuteField, 0, 59);
  const hours = parseField(hourField, 0, 23);
  if (!minutes || !hours) return null;

  let time = Math.floor(from.getTime() / MINUTE_MS) * MINUTE_MS;
  if (direction === 1) time += MINUTE_MS;
  for (let i = 0; i < SEARCH_LIMIT_MINUTES; i++) {
    const candidate = new Date(time);
    if (hours.has(candidate.getUTCHours()) && minutes.has(candidate.getUTCMinutes())) return candidate;
    time += direction * MINUTE_MS;
  }
  return null;
}

export function sectionStatus(
  kind: RunKind,
  data: PublishingStatusData,
  now: Date,
): SectionStatus {
  const job = data.jobs.find((entry) => entry.kind === kind) ?? null;
  const lastConfirmed = data.runs.find((run) => run.kind === kind) ?? null;
  const base = { nextRun: null, lastScheduled: null, lastConfirmed };

  if (!job) return { ...base, state: "unknown", reason: "no_schedule" };
  if (!job.active) return { ...base, state: "paused", reason: "schedule_paused" };

  const nextRun = cronRun(job.schedule, now, 1);
  let lastScheduled = cronRun(job.schedule, now, -1);
  if (lastScheduled && now.getTime() - lastScheduled.getTime() < RECORDING_GRACE_MS) {
    lastScheduled = cronRun(job.schedule, new Date(lastScheduled.getTime() - MINUTE_MS), -1);
  }
  const timing = { nextRun, lastScheduled, lastConfirmed };

  if (kind === "publishing") {
    const window = data.publishing_window;
    if (!window || new Date(window.expires_at).getTime() <= now.getTime()) {
      return { ...timing, nextRun: null, state: "paused", reason: "no_publishing_window" };
    }
    // Before the window opened, a scheduled time could not have produced a run.
    if (lastScheduled && lastScheduled.getTime() < new Date(window.starts_at).getTime()) {
      return { ...timing, state: "unknown", reason: "no_run_in_window_yet" };
    }
  }

  if (!lastScheduled) return { ...timing, state: "unknown", reason: "schedule_unreadable" };
  if (!lastConfirmed) return { ...timing, state: "unknown", reason: "no_confirmed_run" };

  const confirmedAt = new Date(lastConfirmed.started_at).getTime();
  if (!(confirmedAt >= lastScheduled.getTime() - MINUTE_MS)) {
    return { ...timing, state: "unknown", reason: "latest_run_not_confirmed" };
  }
  if (lastConfirmed.status === "success") return { ...timing, state: "confirmed", reason: "run_confirmed" };
  if (lastConfirmed.status === "running" || !lastConfirmed.completed_at) {
    return { ...timing, state: "unknown", reason: "run_not_finished" };
  }
  return { ...timing, state: "failed", reason: "run_failed" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const text = (value: unknown) => (typeof value === "string" ? value : null);
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const kindOf = (value: unknown): RunKind | null =>
  value === "collection" || value === "publishing" ? value : null;

/** Reads the database reply; anything missing stays null instead of becoming zero. */
export function parsePublishingStatus(value: unknown): PublishingStatusData | null {
  if (!isRecord(value)) return null;
  const jobs: ScheduledJob[] = [];
  for (const entry of Array.isArray(value["jobs"]) ? value["jobs"] : []) {
    if (!isRecord(entry)) continue;
    const kind = kindOf(entry["kind"]);
    const schedule = text(entry["schedule"]);
    if (!kind || !schedule) continue;
    jobs.push({
      kind, schedule, name: text(entry["name"]) ?? "",
      active: entry["active"] === true, last_fired_at: text(entry["last_fired_at"]),
    });
  }
  const runs: JournalRun[] = [];
  for (const entry of Array.isArray(value["runs"]) ? value["runs"] : []) {
    if (!isRecord(entry)) continue;
    const kind = kindOf(entry["kind"]);
    const id = text(entry["id"]);
    const startedAt = text(entry["started_at"]);
    if (!kind || !id || !startedAt) continue;
    runs.push({
      id, kind, started_at: startedAt, status: text(entry["status"]) ?? "unknown",
      completed_at: text(entry["completed_at"]), published: count(entry["published"]),
      failed: count(entry["failed"]), error: text(entry["error"]),
      items_collected: count(entry["items_collected"]), ai_calls: count(entry["ai_calls"]),
      generation_attempts: count(entry["generation_attempts"]), pilot_stop: text(entry["pilot_stop"]),
    });
  }
  runs.sort((a, b) => b.started_at.localeCompare(a.started_at));
  const window = value["publishing_window"];
  const startsAt = isRecord(window) ? text(window["starts_at"]) : null;
  const expiresAt = isRecord(window) ? text(window["expires_at"]) : null;
  return {
    generated_at: text(value["generated_at"]) ?? "",
    jobs, runs,
    publishing_window: isRecord(window) && startsAt && expiresAt
      ? { starts_at: startsAt, expires_at: expiresAt, max_published_per_24h: count(window["max_published_per_24h"]) }
      : null,
  };
}

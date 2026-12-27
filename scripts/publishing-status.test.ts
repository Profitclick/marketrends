import { test, expect } from "bun:test";
import { cronRun, sectionStatus, type PublishingStatusData, type JournalRun } from "../src/lib/publishingStatus";

const at = (iso: string) => new Date(iso);
const run = (kind: JournalRun["kind"], started: string, status = "success"): JournalRun => ({
  id: started, kind, status, started_at: started, completed_at: started, published: 0, failed: 0,
  error: null, items_collected: 5, ai_calls: 0, generation_attempts: 0, pilot_stop: null,
});
const data = (over: Partial<PublishingStatusData> = {}): PublishingStatusData => ({
  generated_at: "2026-12-27T02:00:00Z",
  jobs: [
    { kind: "collection", name: "collect", schedule: "11 */3 * * *", active: true, last_fired_at: null },
    { kind: "publishing", name: "publish", schedule: "15 9,21 * * *", active: true, last_fired_at: null },
  ],
  publishing_window: { starts_at: "2026-12-20T00:00:00Z", expires_at: "2027-01-03T00:00:00Z", max_published_per_24h: 1 },
  runs: [],
  ...over,
});

test("the next run comes from the real schedule, in UTC", () => {
  expect(cronRun("11 */3 * * *", at("2026-12-27T01:52:00Z"), 1)?.toISOString()).toBe("2026-12-27T03:11:00.000Z");
  expect(cronRun("15 9,21 * * *", at("2026-12-27T01:52:00Z"), 1)?.toISOString()).toBe("2026-12-27T09:15:00.000Z");
  expect(cronRun("15 9,21 * * *", at("2026-12-27T01:52:00Z"), -1)?.toISOString()).toBe("2026-12-26T21:15:00.000Z");
});

test("a schedule that cannot be read with certainty gives no time", () => {
  expect(cronRun("0 6 * * 1", at("2026-12-27T01:52:00Z"), 1)).toBeNull();
  expect(cronRun("every 30 min", at("2026-12-27T01:52:00Z"), 1)).toBeNull();
});

test("publishing is unknown when the latest scheduled run is not in the journal", () => {
  const now = at("2026-12-27T01:52:00Z");
  const status = sectionStatus("publishing", data({ runs: [run("publishing", "2026-12-26T09:15:03Z")] }), now);
  expect(status.state).toBe("unknown");
  expect(status.reason).toBe("latest_run_not_confirmed");
});

test("a collection run never confirms publishing", () => {
  const now = at("2026-12-27T01:52:00Z");
  const status = sectionStatus("publishing", data({ runs: [run("collection", "2026-12-27T00:11:01Z")] }), now);
  expect(status.state).toBe("unknown");
  expect(sectionStatus("collection", data({ runs: [run("collection", "2026-12-27T00:11:01Z")] }), now).state).toBe("confirmed");
});

test("publishing is confirmed only by a finished journal run for the latest scheduled time", () => {
  const now = at("2026-12-27T01:52:00Z");
  expect(sectionStatus("publishing", data({ runs: [run("publishing", "2026-12-26T21:15:03Z")] }), now).state).toBe("confirmed");
  expect(sectionStatus("publishing", data({ runs: [run("publishing", "2026-12-26T21:15:03Z", "failed")] }), now).state).toBe("failed");
});

test("without an active publishing window, publishing is not shown as active", () => {
  const now = at("2026-12-27T01:52:00Z");
  const status = sectionStatus("publishing", data({ publishing_window: null, runs: [run("publishing", "2026-12-26T21:15:03Z")] }), now);
  expect(status.state).toBe("paused");
  expect(status.nextRun).toBeNull();
});

test("a missing or paused schedule is never reported as healthy", () => {
  const now = at("2026-12-27T01:52:00Z");
  expect(sectionStatus("collection", data({ jobs: [] }), now).state).toBe("unknown");
  const paused = data({ jobs: [{ kind: "collection", name: "c", schedule: "11 */3 * * *", active: false, last_fired_at: null }] });
  expect(sectionStatus("collection", paused, now).state).toBe("paused");
});

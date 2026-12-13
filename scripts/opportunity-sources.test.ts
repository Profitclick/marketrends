import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  OPERATIONAL_SOURCES, RESEARCH_SOURCE, RESEARCH_STATUS,
  isOperational, isResearch, sortResearch, toResearchView, type ResearchRow,
} from "../src/lib/opportunitySources";

// Imported keyword research is observation only: it must stay out of the
// operative opportunity lists, and an unknown estimate must never become 0.

const read = (rel: string) => fs.readFileSync(path.join(import.meta.dir, "..", "src", rel), "utf8");

const research = (keyword: string, semrush: Record<string, unknown>, extra: unknown[] = []): ResearchRow => ({
  id: keyword, keyword, category: "finans-marked", source: RESEARCH_SOURCE, status: RESEARCH_STATUS,
  metadata: { external_signals: [{ provider: "semrush", ...semrush }, ...extra], mapping: { vertical_hint: "fintech" } },
});

describe("operative and research opportunities stay apart", () => {
  test("the verified source values are topics, entities and keyword_import", () => {
    expect([...OPERATIONAL_SOURCES]).toEqual(["topics", "entities"]);
    expect(RESEARCH_SOURCE).toBe("keyword_import");
    expect(RESEARCH_STATUS).toBe("research");
  });

  test("topic and entity rows are operative; imported rows are not", () => {
    expect(isOperational({ source: "topics" })).toBe(true);
    expect(isOperational({ source: "entities" })).toBe(true);
    expect(isOperational({ source: "keyword_import" })).toBe(false);
    expect(isOperational({ source: null })).toBe(false);
  });

  test("only keyword_import rows with status research count as research", () => {
    expect(isResearch({ source: "keyword_import", status: "research" })).toBe(true);
    expect(isResearch({ source: "keyword_import", status: "new" })).toBe(false);
    expect(isResearch({ source: "topics", status: "research" })).toBe(false);
  });

  test("an unknown provider estimate stays unknown, never 0", () => {
    const v = toResearchView(research("ai aksjer norge", { volume: null, kd: null, cpc: null }));
    expect(v.volume).toBeNull();
    expect(v.kd).toBeNull();
    expect(v.cpc).toBeNull();
    expect(v.abencyVolume).toBeNull();
  });

  test("Semrush and Abency estimates are kept apart, and unvalidated zeros are flagged", () => {
    const v = toResearchView(research("fintech",
      { volume: 720, kd: 52, cpc: 0, cpc_currency: "USD", zero_unvalidated: ["cpc"] },
      [{ provider: "abency", volume: 590 }]));
    expect(v.volume).toBe(720);
    expect(v.abencyVolume).toBe(590);
    expect(v.cpc).toBe(0);
    expect(v.unvalidatedZeros).toEqual(["cpc"]);
    expect(v.verticalConfirmed).toBe(false);
  });

  test("research is ordered by estimated volume with unknown last", () => {
    const rows = [
      research("ukjent", { volume: null }), research("liten", { volume: 50 }), research("stor", { volume: 9000 }),
    ].map(toResearchView);
    expect(sortResearch(rows).map((r) => r.keyword)).toEqual(["stor", "liten", "ukjent"]);
  });

  test("the admin lists query operative sources only and read research separately", () => {
    const center = read("components/OpportunityCenter.tsx");
    expect(center).toContain('.in("source", [...OPERATIONAL_SOURCES])');
    expect(center).toContain("nullsFirst: false");
    expect(center).toContain('.eq("source", RESEARCH_SOURCE)');
    expect(center).toContain('.eq("status", RESEARCH_STATUS)');
    expect(read("components/TopicHeatmap.tsx")).toContain('.in("source", [...OPERATIONAL_SOURCES])');
  });
});

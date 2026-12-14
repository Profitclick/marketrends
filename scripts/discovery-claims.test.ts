import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  BASIS_DATA_SOURCE, MEASURED_READERSHIP_SOURCES, READERSHIP_CLAIMS,
  discoveryLabel, discoveryNote, type RankingBasis,
} from "../src/lib/discoveryLabels";
import { HOMEPAGE_CATEGORIES, TIMELINE_SIZE, planHomepage } from "../src/lib/homepagePlan";

// GATE 1: a public heading may only claim what the ranking behind it measures.
// The tests tie each heading to the data source of the list it sits on; they do
// not ban words.

const SRC = path.join(import.meta.dir, "..", "src");
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8");
const publicFiles = () => {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "ui" && e.name !== "integrations") walk(p); }
      else if (/\.tsx?$/.test(e.name)) out.push(p);
    }
  };
  for (const d of ["components", "pages", "routes"]) walk(path.join(SRC, d));
  return out;
};

/** Each ranked list, the basis it declares, and the query that must back that basis. */
const RANKED_LISTS: { file: string; basis: RankingBasis }[] = [
  { file: "components/CentralStories.tsx", basis: "semantic_relations" },
  { file: "components/EditorsPicks.tsx", basis: "semantic_relations" },
  { file: "components/TrendingTopics.tsx", basis: "internal_coverage" },
];

describe("discovery headings match their data source", () => {
  for (const { file, basis } of RANKED_LISTS) {
    test(`${file} declares ${basis}, queries it, and takes its heading from the label table`, () => {
      const src = read(file);
      expect(src).toContain(`const BASIS: RankingBasis = "${basis}"`);
      for (const source of BASIS_DATA_SOURCE[basis]) expect(src).toContain(source);
      expect(src).toContain("discoveryLabel(BASIS");
      // the heading is not typed by hand anywhere in the component
      for (const claim of READERSHIP_CLAIMS) expect(src).not.toContain(claim);
    });
  }

  test("the sidebar list of remaining articles is labelled as newest-first", () => {
    expect(read("components/NewsSidebar.tsx")).toContain('discoveryLabel("recency")');
  });

  test("a readership heading exists only for a list backed by a measured readership source", () => {
    // Today no such source exists, so no public file may carry the claim...
    expect(MEASURED_READERSHIP_SOURCES).toEqual([]);
    expect(() => discoveryLabel("measured_readership", "day")).toThrow();
    const offenders = publicFiles().filter((f) => {
      const src = fs.readFileSync(f, "utf8");
      const claims = READERSHIP_CLAIMS.some((c) => src.includes(c)) || /mest leste/i.test(src);
      const backed = MEASURED_READERSHIP_SOURCES.length > 0 &&
        MEASURED_READERSHIP_SOURCES.some((s) => src.includes(s)) && src.includes('"measured_readership"');
      return claims && !backed;
    });
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  test("...and the claim becomes available once a measured source is registered", () => {
    // The label table keeps the readership headings so real data can use them later.
    expect(READERSHIP_CLAIMS).toEqual(["Mest lest i dag", "Mest lest denne uken", "Mest lest"]);
  });

  test("labels for proxies do not claim readership, popularity or editorial selection", () => {
    for (const basis of ["semantic_relations", "internal_coverage", "recency", "timeline"] as const) {
      for (const window of ["day", "week", "none"] as const) {
        const label = `${discoveryLabel(basis, window)} ${discoveryNote(basis)}`.toLowerCase();
        expect(label).not.toMatch(/\blest\b|populær|redaktør|editor/);
      }
    }
  });

  test("no list of relation counts is presented as an editor's choice", () => {
    const src = read("components/EditorsPicks.tsx");
    expect(src).toContain("article_relations");
    expect(src).not.toMatch(/Redaktørens valg|Editor's Picks/);
  });

  test("the trending page describes itself without readership or real-time claims", () => {
    const descriptions = [read("routes/trending.tsx"), read("pages/Trending.tsx"),
      fs.readFileSync(path.join(SRC, "..", "scripts", "prerender.mjs"), "utf8")];
    const expected = "Oversikt over de nyeste sakene og de mest omtalte temaene og aktørene i Marketrends sin dekning av finans, krypto, AI og teknologi.";
    for (const d of descriptions) {
      expect(d).toContain(expected);
      // No real-time, growth or market-moving claim: the page ranks our own coverage.
      expect(d).not.toMatch(/Sanntidsoversikt|Trending nå|Stiger raskt|Raskest voksende|temaer i vekst|beveger markedet|akkurat nå|Markedspuls/);
    }
    const page = read("pages/Trending.tsx");
    expect(page).toContain("ikke på lesertall eller søkedata");
    expect(page).toContain("(t.momentum_score ?? 0) > 0");
    expect(page).toContain("(t.articles_last_7d ?? 0) > 0");
  });

  test("intent scores are labelled as internal signals, not measured search demand", () => {
    const panel = read("components/SearchIntentPanel.tsx");
    expect(panel).toContain("Interne signaler fra eget arkiv, ikke målt søkeetterspørsel");
    expect(panel).not.toMatch(/>Etterspørsel:/);
  });

  test("the opportunity panel reports a server-side generation stop instead of a generic error", () => {
    expect(read("components/OpportunityCenter.tsx")).toContain("generation_disabled");
  });

  test("removed sections have no remaining references", () => {
    const all = publicFiles().map((f) => fs.readFileSync(f, "utf8")).join("\n");
    for (const name of ["MostReadToday", "MostReadThisWeek", "PopularNow", "MarketPulse"]) expect(all).not.toContain(name);
  });
});

describe("homepage plan", () => {
  const NOW = Date.parse("2026-12-09T12:00:00Z");
  const cats = HOMEPAGE_CATEGORIES.map((c) => c.name);
  const make = (n: number, hoursApart = 3) =>
    Array.from({ length: n }, (_, i) => ({
      id: `a${i}`, category: cats[i % cats.length]!, created_at: new Date(NOW - i * hoursApart * 3600_000).toISOString(),
    }));

  test("no article appears in two primary sections", () => {
    const plan = planHomepage(make(120));
    const ids = [...plan.hero, ...plan.headlines, ...plan.timeline, ...plan.categories.flatMap((c) => c.articles), ...plan.more].map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.hero.length).toBe(4);
    expect(plan.headlines.length).toBe(6);
  });

  test("order is hero, then headlines, then the timeline, then categories in the fixed order", () => {
    const plan = planHomepage(make(120));
    expect(plan.hero.map((a) => a.id)).toEqual(["a0", "a1", "a2", "a3"]);
    expect(plan.headlines[0]!.id).toBe("a4");
    expect(plan.timeline.map((a) => a.id)).toEqual(Array.from({ length: TIMELINE_SIZE }, (_, i) => `a${10 + i}`));
    expect(plan.categories.map((c) => c.name)).toEqual(cats);
  });

  test("a category never borrows articles from another one, and empty categories are dropped", () => {
    const only = make(40).filter((a) => a.category === cats[0] || a.category === cats[1]);
    const plan = planHomepage(only);
    for (const c of plan.categories) for (const a of c.articles) expect(a.category).toBe(c.name);
    expect(plan.categories.every((c) => c.articles.length > 0)).toBe(true);
    expect(plan.categories.length).toBeLessThanOrEqual(2);
  });

  test("a quiet period still fills the timeline with the newest remaining stories", () => {
    const old = make(60).map((a) => ({ ...a, created_at: "2026-11-09T00:00:00Z" }));
    const plan = planHomepage(old);
    expect(plan.timeline.length).toBe(TIMELINE_SIZE);
    expect(plan.hero.length).toBe(4);
  });

  test("an empty archive yields empty sections, not an error", () => {
    const plan = planHomepage([]);
    expect(plan).toEqual({ hero: [], headlines: [], timeline: [], categories: [], more: [] });
  });
});

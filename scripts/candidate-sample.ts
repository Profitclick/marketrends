// Read-only candidate sample for ORGANIC GROWTH LAUNCH V1. No database writes, no AI calls.
//
//   bun scripts/candidate-sample.ts            fetch the verified feeds, store them as a snapshot, then measure
//   SNAPSHOT=1 bun scripts/candidate-sample.ts measure the stored snapshot again (same data, same clock)
//
// The snapshot (candidate-items.json) holds titles, links, short descriptions and dates only, so
// a rule change can be compared on identical data. Optional input: /tmp/known-articles.json
// (read-only export of recent article URLs and titles) and /tmp/og/seeds.json (cluster seed names).
import fs from "node:fs";
import { parseRSS } from "../supabase/functions/fetch-and-process-feeds/rss-parse.ts";
import { discover, sourceKey, titleTokens } from "../supabase/functions/fetch-and-process-feeds/discovery.ts";
import { evidenceFromHtml } from "../supabase/functions/fetch-and-process-feeds/source-evidence.ts";

const DIR = "docs/ops/organic-growth";
const UA = "Mozilla/5.0 (compatible; MarketrendsBot/1.0; +https://marketrends.no)";
const BASELINE = new Set(["norges-bank-press", "norges-bank-speeches", "ssb-news", "finanstilsynet-news", "regjeringen-all",
  "sec-press", "ecb-press", "fed-press", "e24", "kode24", "digi", "tu", "cnbc", "marketwatch", "coindesk", "the-block", "techcrunch", "the-verge", "wired"]);
type Item = { feed: string; title: string; link: string; description: string; pubDate: string };
type Snapshot = { measured_at: string; feeds: Record<string, { status: number | null; items: number }>; graph_terms: string[];
  known: { source_url: string; title: string; recent: boolean }[]; items: Item[] };
const readJson = <T>(path: string, fallback: T): T => fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) : fallback;

let snapshot: Snapshot;
if (process.env.SNAPSHOT) {
  snapshot = JSON.parse(fs.readFileSync(`${DIR}/candidate-items.json`, "utf8"));
} else {
  const probes: { id: string; url: string; type: string; group?: string }[] = JSON.parse(fs.readFileSync(`${DIR}/sources/probes.json`, "utf8"));
  const feeds: Snapshot["feeds"] = {};
  const items = (await Promise.all(probes.filter((p) => BASELINE.has(p.id) || p.group === "international").map(async (p) => {
    try {
      const res = await fetch(p.url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
      const parsed = res.ok ? parseRSS(await res.text(), 200) : [];
      feeds[p.id] = { status: res.status, items: parsed.length };
      return parsed.map((i): Item => ({ feed: p.id, title: i.title, link: i.link, description: (i.description ?? "").slice(0, 300), pubDate: i.pubDate }));
    } catch { feeds[p.id] = { status: null, items: 0 }; return []; }
  }))).flat();
  snapshot = {
    measured_at: new Date().toISOString(), feeds,
    graph_terms: [...new Set(readJson<{ node_name: string }[]>("/tmp/og/seeds.json", []).map((n) => n.node_name))].sort(),
    known: readJson("/tmp/known-articles.json", []), items,
  };
  fs.writeFileSync(`${DIR}/candidate-items.json`, JSON.stringify(snapshot) + "\n");
}

const now = Date.parse(snapshot.measured_at);
const measure = (items: Item[], graphTerms: string[]) => {
  const candidates = discover(items, {
    now, graphTerms,
    knownSourceKeys: new Set(snapshot.known.map((k) => sourceKey(k.source_url)).filter((k): k is string => k !== null)),
    knownTitleTokens: snapshot.known.filter((k) => k.recent).map((k) => titleTokens(k.title)),
  });
  const count = (key: (c: (typeof candidates)[number]) => string[]) => {
    const out: Record<string, number> = {};
    for (const c of candidates) for (const k of key(c)) out[k] = (out[k] ?? 0) + 1;
    return out;
  };
  const qualified = candidates.filter((c) => c.qualified);
  return { candidates, qualified, summary: {
    feed_items: items.length, registered_unique_items: candidates.length, qualified: qualified.length,
    qualified_for_news_pilot: qualified.filter((c) => c.source.autoPublish && c.route === "news").length,
    qualified_by_relevance: count((c) => c.qualified ? [c.signals.relevanceKind] : []),
    qualified_by_route: count((c) => c.qualified ? [c.route] : []),
    qualified_by_source_kind: count((c) => c.qualified ? [c.source.kind] : []),
    rejection_reasons: count((c) => c.reasons),
  } };
};

const baselineItems = snapshot.items.filter((i) => BASELINE.has(i.feed));
const sameFeeds = measure(baselineItems, snapshot.graph_terms);
const all = measure(snapshot.items, snapshot.graph_terms);
const withEvidence = process.env.SNAPSHOT && process.env.NO_EVIDENCE ? [] : await Promise.all(all.qualified.map(async (c) => {
  const base = { ...c, source: c.source.id, auto_publish_source: c.source.autoPublish };
  if (!c.source.autoPublish) return { ...base, source_page_status: null, evidence_chars: null, enough_evidence: null }; // never fetched: not a pilot source
  try {
    const res = await fetch(c.link, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
    const evidenceChars = res.ok ? [...evidenceFromHtml(await res.text())].length : 0;
    return { ...base, source_page_status: res.status, evidence_chars: evidenceChars, enough_evidence: evidenceChars >= 800 };
  } catch { return { ...base, source_page_status: null, evidence_chars: 0, enough_evidence: false }; }
}));
const out = {
  measured_at: snapshot.measured_at, snapshot: "candidate-items.json", feeds: snapshot.feeds,
  baseline_feeds: sameFeeds.summary, with_international_feeds: all.summary, candidates: withEvidence,
};
fs.writeFileSync(`${DIR}/candidate-sample.json`, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify({ ...out, candidates: undefined, feeds: undefined }, null, 1));
for (const c of all.qualified) console.log(`${c.score} | ${c.source.id} | ${c.route} | ${c.ageHours}h | ${c.signals.relevanceKind}:${c.signals.relevanceBasis.join("+")} | corr=${c.signals.corroboration} | ${c.title.slice(0, 100)}`);

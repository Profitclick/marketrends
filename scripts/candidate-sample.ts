// Read-only candidate sample for ORGANIC GROWTH LAUNCH V1. Fetches the verified feeds,
// runs the production discovery rules and, for qualified candidates, reads the source
// page to measure available evidence. No database writes, no AI calls.
// Input: /tmp/known-articles.json (read-only export of recent article URLs and titles).
import fs from "node:fs";
import { parseRSS } from "../supabase/functions/fetch-and-process-feeds/rss-parse.ts";
import { discover, sourceKey, titleTokens } from "../supabase/functions/fetch-and-process-feeds/discovery.ts";
import { evidenceFromHtml } from "../supabase/functions/fetch-and-process-feeds/source-evidence.ts";

const UA = "Mozilla/5.0 (compatible; MarketrendsBot/1.0; +https://marketrends.no)";
const FEED_IDS = new Set(["norges-bank-press", "norges-bank-speeches", "ssb-news", "finanstilsynet-news", "regjeringen-all",
  "sec-press", "ecb-press", "fed-press", "e24", "kode24", "digi", "tu", "cnbc", "marketwatch", "coindesk", "the-block", "techcrunch", "the-verge", "wired"]);
const probes: { id: string; url: string; type: string }[] = JSON.parse(fs.readFileSync("docs/ops/organic-growth/sources/probes.json", "utf8"));
const known: { source_url: string; title: string; recent: boolean }[] = JSON.parse(fs.readFileSync("/tmp/known-articles.json", "utf8"));
const now = Date.now();

const items = (await Promise.all(probes.filter((p) => FEED_IDS.has(p.id)).map(async (p) => {
  try {
    const res = await fetch(p.url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
    return res.ok ? parseRSS(await res.text(), 200) : [];
  } catch { return []; }
}))).flat();

const candidates = discover(items, {
  now,
  knownSourceKeys: new Set(known.map((k) => sourceKey(k.source_url)).filter((k): k is string => k !== null)),
  knownTitleTokens: known.filter((k) => k.recent).map((k) => titleTokens(k.title)),
});
const qualified = candidates.filter((c) => c.qualified);
const withEvidence = await Promise.all(qualified.map(async (c) => {
  try {
    const res = await fetch(c.link, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
    const evidenceChars = res.ok ? [...evidenceFromHtml(await res.text())].length : 0;
    return { ...c, source: c.source.id, auto_publish_source: c.source.autoPublish, source_page_status: res.status, evidence_chars: evidenceChars, enough_evidence: evidenceChars >= 800 };
  } catch { return { ...c, source: c.source.id, auto_publish_source: c.source.autoPublish, source_page_status: null, evidence_chars: 0, enough_evidence: false }; }
}));
const reasonCounts: Record<string, number> = {};
for (const c of candidates) for (const r of c.reasons) reasonCounts[r] = (reasonCounts[r] ?? 0) + 1;
const out = {
  measured_at: new Date(now).toISOString(), feed_items: items.length, registered_unique_items: candidates.length,
  qualified: qualified.length, rejection_reasons: reasonCounts, candidates: withEvidence,
};
fs.writeFileSync("docs/ops/organic-growth/candidate-sample.json", JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify({ ...out, candidates: undefined }));
for (const c of withEvidence) console.log(`${c.score} | ${c.source} | ${c.ageHours}h | ev=${c.evidence_chars} | auto=${c.auto_publish_source} | corr=${c.signals.corroboration} | ${c.title.slice(0, 110)}`);

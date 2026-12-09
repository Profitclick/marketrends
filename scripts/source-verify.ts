// Read-only source verification for the ORGANIC GROWTH registration package.
// Fetches each candidate source once, parses feeds with the production parser and
// writes the measured responses to docs/ops/organic-growth/sources/verification.json.
// No database access, no AI calls. Run: bun scripts/source-verify.ts
import fs from "node:fs";
import { parseRSS } from "../supabase/functions/fetch-and-process-feeds/rss-parse.ts";

const UA = "Mozilla/5.0 (compatible; MarketrendsBot/1.0; +https://marketrends.no)";
type Probe = { id: string; url: string; type: "feed" | "api" | "rights"; expect?: RegExp };

const probes: Probe[] = JSON.parse(fs.readFileSync("docs/ops/organic-growth/sources/probes.json", "utf8"))
  .map((p: Probe & { expect?: string }) => ({ ...p, ...(p.expect ? { expect: new RegExp(p.expect, "i") } : {}) }));

async function probe(p: Probe) {
  const started = Date.now();
  try {
    const res = await fetch(p.url, { headers: { "User-Agent": UA, Accept: "*/*" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    const base = {
      id: p.id, type: p.type, url: p.url, final_url: res.url, status: res.status,
      content_type: res.headers.get("content-type"), bytes: text.length, ms: Date.now() - started,
    };
    if (p.type === "feed") {
      const items = res.ok ? parseRSS(text, 200) : [];
      const times = items.map((i) => Date.parse(i.pubDate)).filter(Number.isFinite).sort((a, b) => b - a);
      const past = times.filter((t) => t <= started);
      const gaps = past.slice(0, -1).map((t, i) => (t - (past[i + 1] ?? t)) / 3_600_000).sort((a, b) => a - b);
      return {
        ...base,
        raw_items: (text.match(/<(item|entry)[\s>]/gi) ?? []).length,
        parsed_items: items.length,
        items_with_valid_date: times.length,
        future_dated_items: times.length - past.length,
        newest_item: past[0] ? new Date(past[0]).toISOString() : null,
        newest_age_hours: past[0] ? Number(((started - past[0]) / 3_600_000).toFixed(1)) : null,
        median_hours_between_items: gaps.length ? Number((gaps[Math.floor(gaps.length / 2)] ?? 0).toFixed(1)) : null,
        median_description_chars: items.length ? [...items].map((i) => i.description.length).sort((a, b) => a - b)[Math.floor(items.length / 2)] : null,
        channel_title: text.match(/<title[^>]*>(?:<!\[CDATA\[)?([^<\]]+)/i)?.[1]?.trim() ?? null,
        sample_title: items[0]?.title ?? null,
        sample_link_host: items[0] ? new URL(items[0].link).hostname : null,
      };
    }
    const matched = p.expect ? text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").match(p.expect) : null;
    return { ...base, ...(p.expect ? { expected_phrase_found: matched ? matched[0].slice(0, 200) : null } : { sample: text.slice(0, 160).replace(/\s+/g, " ") }) };
  } catch (error) {
    return { id: p.id, type: p.type, url: p.url, status: null, error: String(error).slice(0, 160), ms: Date.now() - started };
  }
}

const results = await Promise.all(probes.map(probe));
fs.writeFileSync("docs/ops/organic-growth/sources/verification.json",
  JSON.stringify({ measured_at: new Date().toISOString(), user_agent: UA, results }, null, 1) + "\n");
for (const r of results as Record<string, unknown>[]) {
  console.log([r["id"], r["status"], r["type"] === "feed" ? `raw=${r["raw_items"]} parsed=${r["parsed_items"]} dated=${r["items_with_valid_date"]} future=${r["future_dated_items"]} newest=${r["newest_age_hours"]}h median=${r["median_hours_between_items"]}h desc=${r["median_description_chars"]}` : (r["expected_phrase_found"] ?? r["sample"] ?? r["error"])].join(" | ").slice(0, 230));
}

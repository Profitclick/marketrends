// Evidence for a candidate comes from the verified primary source's own article page, read
// before the candidate is registered and again before generation. The deterministic discovery
// model alone decides which items qualify and how they rank; the page is read only for those.
import { candidateObservation } from "./candidate-registry.ts";
import { type Candidate, sourceKey } from "./discovery.ts";
import { evidenceFromHtml } from "./source-evidence.ts";
import { inDocumentedScope, sourceForUrl } from "./source-registry.ts";

export const MIN_EVIDENCE_CHARS = 800;
export const MAX_EVIDENCE_PAGES_PER_RUN = 5;
const MAX_PAGE_BYTES = 2_000_000;

/** A candidate that may be registered and generated: qualified news from a primary source with confirmed reuse terms. */
export function pilotEligible(candidate: Candidate): boolean {
  return candidate.qualified && candidate.route === "news" &&
    candidate.source.kind === "primary" && candidate.source.autoPublish;
}

export type PageEvidence = { text: string; reason: string | null };
type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

function permitted(url: string, sourceId: string): boolean {
  const source = sourceForUrl(url);
  return !!source && source.id === sourceId && source.kind === "primary" && source.autoPublish &&
    url.startsWith("https://") && inDocumentedScope(url, source);
}

/** Reads one source page. Any doubt (host, path, redirect target, type, size, length) returns no text. */
export async function readPrimaryEvidence(
  link: string, maxChars: number, fetcher: Fetcher = fetch, timeoutMs = 10_000,
): Promise<PageEvidence> {
  const source = sourceForUrl(link);
  if (!source || !permitted(link, source.id)) return { text: "", reason: "source_not_permitted" };
  try {
    const page = await fetcher(link, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketrendsBot/1.0)" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The page actually delivered must still belong to the same source and its documented paths.
    if (!permitted(page.url || link, source.id)) { await page.body?.cancel(); return { text: "", reason: "final_host_not_permitted" }; }
    if (!page.ok) { await page.body?.cancel(); return { text: "", reason: `http_${page.status}` }; }
    if (!/html/i.test(page.headers.get("content-type") ?? "")) { await page.body?.cancel(); return { text: "", reason: "not_html" }; }
    const html = await page.text();
    if (html.length > MAX_PAGE_BYTES) return { text: "", reason: "page_too_large" };
    const text = evidenceFromHtml(html, maxChars);
    return [...text].length < MIN_EVIDENCE_CHARS ? { text, reason: "insufficient_evidence" } : { text, reason: null };
  } catch {
    return { text: "", reason: "source_unavailable" };
  }
}

type FeedEntry = { feedId: string; item: { link: string; title: string; pubDate: string } };

/**
 * The registry batch: one observation per discovery-qualified candidate, scored by discovery and
 * measured on the source page. Items discovery did not select are not candidates and are left out.
 */
export async function registryObservations(
  entries: readonly FeedEntry[], discovered: readonly Candidate[],
  read: (link: string) => Promise<PageEvidence>,
) {
  const eligible = discovered.filter(pilotEligible);
  const observations: ReturnType<typeof candidateObservation>[] = [];
  const evidence: { source_key: string; score: number; evidence_chars: number; reason: string | null }[] = [];
  const pages = new Map<string, PageEvidence>(); // the text read in this run, by discovery source key
  for (const candidate of eligible.slice(0, MAX_EVIDENCE_PAGES_PER_RUN)) {
    const entry = entries.find((e) => sourceKey(e.item.link) === candidate.sourceKey);
    if (!entry) continue;
    const page = await read(entry.item.link);
    pages.set(candidate.sourceKey, page);
    observations.push(candidateObservation({ feedId: entry.feedId, preScore: candidate.score, item: entry.item }, page.text));
    evidence.push({ source_key: candidate.sourceKey, score: candidate.score, evidence_chars: [...page.text].length, reason: page.reason });
  }
  return {
    observations, evidence, pages,
    not_selected_by_discovery: entries.length - eligible.length,
    selected_beyond_page_limit: Math.max(eligible.length - MAX_EVIDENCE_PAGES_PER_RUN, 0),
  };
}

/**
 * A scheduled pilot run names no candidate: it takes the strongest discovery-ranked entry whose
 * registry row is qualified and unclaimed. `rows[i]` is the registry row for `ranked[i]`, or null.
 */
export function nextRegisteredCandidate<T>(
  ranked: readonly T[], rows: readonly ({ id?: unknown; reason_code?: unknown; claimed_at?: unknown } | null)[],
): { entry: T; candidateId: string } | null {
  if (rows.length !== ranked.length) return null;
  for (let index = 0; index < ranked.length; index++) {
    const row = rows[index];
    if (row && row.reason_code === "qualified" && !row.claimed_at && typeof row.id === "string" && /^[0-9a-f]{64}$/.test(row.id)) {
      return { entry: ranked[index], candidateId: row.id };
    }
  }
  return null;
}

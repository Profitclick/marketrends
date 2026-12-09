// Deterministic news discovery, before any AI call. Every signal is either
// derived from the item and the source contract or left "unknown": search
// demand, volume and popularity are never invented here.
import { type SourceEntry, sourceForUrl, SOURCE_REGISTRY } from "./source-registry.ts";

export type DiscoveryItem = { title: string; link: string; description: string; pubDate: string };
export type DemandSignal = { clicks: number; impressions: number; measuredOn: string } | null;

export type Candidate = {
  sourceKey: string;
  eventKey: string;
  title: string;
  link: string;
  source: SourceEntry;
  publishedAt: string;
  ageHours: number;
  signals: {
    freshness: number;
    materiality: number;
    norwegianRelevance: number;
    authority: number;
    corroboration: number;      // other registered sources reporting the same event
    topicalAuthority: number;
    demand: "unknown" | "measured";
  };
  reasons: string[];            // why it does not qualify; empty when it does
  score: number;
  qualified: boolean;
};

const TRACKING = /^(utm_[a-z0-9_]+|fbclid|gclid|msclkid)$/i;

/** Normalised identity of a source URL; mirrors public.editorial_source_key in the database. */
export function sourceKey(url: string): string | null {
  let parsed: URL;
  try { parsed = new URL(url.replace(/&(amp|#38|#x26);/gi, "&")); } catch { return null; }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return null;
  const path = parsed.pathname.replace(/\/{2,}/g, "/").replace(/\/$/, "");
  const query = parsed.search.slice(1).split("&")
    .filter((p) => p !== "" && !TRACKING.test(p.split("=")[0] ?? "")).join("&");
  if (path === "" && query === "") return null;
  return `${host}${path}${query ? `?${query}` : ""}`;
}

const STOP = new Set(("og i på av for til med fra om en et den det de som er har å at ikke vil kan skal " +
  "the a an of to in on for and with from at by is are as its new says said after over into").split(" "));

export function titleTokens(title: string): string[] {
  return [...new Set(title.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}%]+/gu, " ").split(" ")
    .filter((t) => t.length > 2 && !STOP.has(t)))].sort();
}

function jaccard(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(a);
  const shared = b.filter((t) => set.has(t)).length;
  return shared / (a.length + b.length - shared);
}

const has = (text: string, pattern: RegExp) => pattern.test(text);
// Material events: decisions, rules, official statistics and corporate actions.
const MATERIAL_STRONG = /(styringsrent|rentebeslutning|rentemøte|pengepolitisk|fomc|interest rate|rate decision|monetary policy|inflasjon|konsumprisindeks|\bkpi\b|\bbnp\b|\bbni\b|\bgdp\b|\bcpi\b|arbeidsledighe|statsbudsjett|forskrift|lovforslag|høring|vedtak|proposes|adopts|final rule|enforcement|charges|overtredelsesgebyr|konsesjon|tilbakekall|konkurs|oppkjøp|fusjon|børsnoter|kvartalsresultat|sanksjon)/i;
const MATERIAL_WEAK = /(rapport|statistikk|prisvekst|boligpris|kronekurs|valuta|eksport|import|investering|utlån|kreditt|kapitalkrav|tilsyn|advarer|warning|stability|stabilitet|framework|rammeverk|regulering|regulation)/i;
const NORWAY = /(norge|norsk|norway|norwegian|oslo børs|oljefondet|\bnbim\b|\bkrone\b|kronen|equinor|\bdnb\b|stortinget|finanstilsynet|norges bank)/i;
// EU rules that reach Norway through the EEA agreement.
const EEA = /(\bmica\b|\bdora\b|ai act|ki-forordning|\bmifid|\bpsd[23]\b|\bcsrd\b|\bgdpr\b|eøs|\beea\b|digital euro|euro area|eurozone|eurosonen)/i;
const TOPICAL = /(kunstig intelligens|\bai\b|\bki\b|krypto|crypto|bitcoin|blokkjede|blockchain|token|stablecoin|fintech|betaling|payment|aksje|fond|obligasjon|rente|bank|børs|invest|startup|halvleder|semiconductor|datasenter|data cent|økonomi|econom|inflasjon|inflation|prisvekst|prisindeks|\\bkpi\\b|\\bbnp\\b|\\bbni\\b|\\bgdp\\b|valuta|krone|eksport|import|skatt|avgift|statsbudsjett|finans|kreditt|utlån|hvitvask|\\bamla\\b|verdipapir|securities|kapital|konjunktur|nasjonalregnskap|arbeidsledig|lønn|bolig)/i;

export type DiscoveryOptions = {
  now: number;
  registry?: readonly SourceEntry[];
  knownSourceKeys?: ReadonlySet<string>;     // articles and candidates already processed
  knownTitleTokens?: readonly string[][];    // recent published titles, for event duplicates
  demand?: (candidate: { title: string; link: string }) => DemandSignal;
  minScore?: number;
};

export const DISCOVERY_MIN_SCORE = 0.7;
export const MAX_AGE_HOURS = 72;

export function discover(items: readonly DiscoveryItem[], options: DiscoveryOptions): Candidate[] {
  const registry = options.registry ?? SOURCE_REGISTRY;
  const minScore = options.minScore ?? DISCOVERY_MIN_SCORE;
  const seen = new Set<string>();
  const prepared: { item: DiscoveryItem; source: SourceEntry; key: string; tokens: string[]; time: number }[] = [];

  for (const item of items) {
    const key = sourceKey(item.link);
    const source = sourceForUrl(item.link, registry);
    const time = Date.parse(item.pubDate);
    if (!key || !source || !item.title.trim() || seen.has(key)) continue; // unregistered, invalid or repeated URL
    seen.add(key);
    prepared.push({ item, source, key, tokens: titleTokens(item.title), time });
  }

  const candidates = prepared.map((entry): Candidate => {
    const text = `${entry.item.title} ${entry.item.description}`;
    const reasons: string[] = [];
    const ageHours = Number.isFinite(entry.time) ? (options.now - entry.time) / 3_600_000 : NaN;
    if (!Number.isFinite(ageHours)) reasons.push("invalid_publication_time");
    else if (ageHours < -0.1) reasons.push("published_in_future");
    else if (ageHours > MAX_AGE_HOURS) reasons.push("stale");

    const freshness = !Number.isFinite(ageHours) || ageHours < -0.1 || ageHours > MAX_AGE_HOURS ? 0
      : ageHours <= 6 ? 1 : ageHours <= 24 ? 0.7 : 0.3;
    const materiality = has(text, MATERIAL_STRONG) ? 1 : has(text, MATERIAL_WEAK) ? 0.5 : 0;
    const norwegianRelevance = entry.source.norwegian || has(text, NORWAY) ? 1 : has(text, EEA) ? 0.7 : 0;
    const corroboration = new Set(prepared
      .filter((other) => other.source.id !== entry.source.id && jaccard(entry.tokens, other.tokens) >= 0.5)
      .map((other) => other.source.id)).size;
    const topicalAuthority = has(text, TOPICAL) ? 1 : 0;
    const demandSignal = options.demand?.({ title: entry.item.title, link: entry.item.link }) ?? null;

    if (materiality === 0) reasons.push("not_material");
    // A routine item needs a second source; a decision, rule or headline statistic stands alone.
    else if (materiality < 1 && corroboration === 0) reasons.push("routine_item_without_corroboration");
    if (topicalAuthority === 0) reasons.push("outside_editorial_areas");
    if (norwegianRelevance === 0) reasons.push("no_documented_norwegian_relevance");
    if (options.knownSourceKeys?.has(entry.key)) reasons.push("already_processed");
    if ((options.knownTitleTokens ?? []).some((known) => jaccard(entry.tokens, known) >= 0.6)) {
      reasons.push("event_already_covered");
    }
    // Secondary press alone is not evidence: it needs a second registered source.
    if (entry.source.kind === "secondary" && corroboration === 0) reasons.push("uncorroborated_secondary_source");

    // Demand is not part of the score while it is unknown: no invented signal.
    const score = Number((0.25 * freshness + 0.25 * materiality + 0.2 * norwegianRelevance +
      0.2 * entry.source.authority + 0.05 * Math.min(corroboration, 2) / 2 + 0.05 * topicalAuthority).toFixed(4));
    if (score < minScore) reasons.push("below_score");

    return {
      sourceKey: entry.key,
      eventKey: entry.tokens.join(" "),
      title: entry.item.title.trim(),
      link: entry.item.link,
      source: entry.source,
      publishedAt: Number.isFinite(entry.time) ? new Date(entry.time).toISOString() : "",
      ageHours: Number.isFinite(ageHours) ? Number(ageHours.toFixed(2)) : NaN,
      signals: {
        freshness, materiality, norwegianRelevance, authority: entry.source.authority,
        corroboration, topicalAuthority, demand: demandSignal ? "measured" : "unknown",
      },
      reasons,
      score,
      qualified: false,
    };
  });

  // One candidate per event: the highest-authority, then highest-scoring, then newest report wins.
  const ranked = [...candidates].sort((a, b) =>
    b.source.authority - a.source.authority || b.score - a.score ||
    b.publishedAt.localeCompare(a.publishedAt) || a.sourceKey.localeCompare(b.sourceKey));
  const kept: Candidate[] = [];
  for (const candidate of ranked) {
    const tokens = candidate.eventKey.split(" ");
    if (kept.some((winner) => jaccard(tokens, winner.eventKey.split(" ")) >= 0.5)) {
      candidate.reasons.push("same_event_as_stronger_source");
    } else if (candidate.reasons.length === 0) {
      kept.push(candidate);
    }
    candidate.qualified = candidate.reasons.length === 0;
  }
  return ranked.sort((a, b) => Number(b.qualified) - Number(a.qualified) || b.score - a.score ||
    a.sourceKey.localeCompare(b.sourceKey));
}

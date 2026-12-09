// Deterministic news discovery, before any AI call. Every signal is either
// derived from the item and the source contract or left "unknown": search
// demand, volume and popularity are never invented here.
import { type SourceEntry, sourceForUrl, SOURCE_REGISTRY } from "./source-registry.ts";

export type DiscoveryItem = { title: string; link: string; description: string; pubDate: string };
export type DemandSignal = { clicks: number; impressions: number; measuredOn: string } | null;

/** A measured outside signal. Carried with the candidate for the editor; never part of the score. */
export type ExternalSignal = {
  kind: "external_popularity" | "search_interest"; // e.g. Hacker News points; Google Trends rank
  source: string;
  value: number;
  unit: string;
  measuredAt: string;
};

export type RelevanceBasis =
  | "norwegian_source" | "norway_named"                     // direct
  | "eea_regulation" | "global_monetary_policy" | "global_markets_and_currency"
  | "oil_fund_holding" | "technology_adoption" | "crypto_market" | "payments_and_fintech"
  | "existing_coverage";                                    // documented indirect

/** Suggested content type. Only "news" may enter the news pilot. */
export type ContentRoute = "news" | "update" | "evergreen" | "comparison" | "academy" | "market_intelligence" | "tool";

export type Candidate = {
  sourceKey: string;
  eventKey: string;
  title: string;
  link: string;
  source: SourceEntry;
  publishedAt: string;
  ageHours: number;
  route: ContentRoute;
  // Press reports point to an event; facts must then be taken from an authoritative primary source.
  evidence: "primary_source" | "needs_primary_source";
  signals: {
    freshness: number;
    materiality: number;
    norwegianRelevance: number;          // 1 direct, 0.8 documented indirect, 0 none
    relevanceKind: "direct" | "indirect" | "none";
    relevanceBasis: RelevanceBasis[];    // the rule that documents the relevance
    authority: number;                   // editorial judgement of the source, not a measurement
    corroboration: number;               // media coverage: other registered sources reporting the event in this batch
    topicalRelevance: number;            // keyword or graph-term match: relevance, not measured topical authority
    graphMatches: string[];              // existing topic, entity or cluster names found in the item
    gscVisibility: "unknown" | "observed"; // first-party search visibility for our own pages only
    marketDemand: "unknown";             // total market or search demand is not measured anywhere in this system
    external: ExternalSignal[];          // measured outside popularity or search interest, when supplied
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

/**
 * Two headlines report the same event: near-identical wording, or at least three shared
 * significant words within 48 hours (different outlets rarely word a headline alike).
 */
function corroborates(a: { tokens: string[]; time: number }, b: { tokens: string[]; time: number }): boolean {
  const similarity = jaccard(a.tokens, b.tokens);
  if (similarity >= 0.5) return true;
  const set = new Set(a.tokens);
  const shared = b.tokens.filter((t) => set.has(t)).length;
  return shared >= 3 && similarity >= 0.25 && Math.abs(a.time - b.time) <= 48 * 3_600_000;
}

const has = (text: string, pattern: RegExp) => pattern.test(text);
/** Case-sensitive whole-word match for brand and company names ("Meta", "Wise", "Visa"). */
const named = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "u");
/** Whole-word match that also works for æ, ø and å at word edges. */
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "iu");
// Material events: decisions, rules, official statistics and corporate actions.
const MATERIAL_STRONG = word("styringsrent\\p{L}*|rentebeslutning\\p{L}*|rentemøte\\p{L}*|pengepolitisk\\p{L}*|fomc|interest rates?|rate (?:decision|cut|hike|increase)s?|(?:raises|cuts|holds|lowers|hikes) (?:interest |key |policy )?rates?|rentekutt\\p{L}*|renteheving\\p{L}*|monetary policy|inflasjon\\p{L}*|inflation|konsumprisindeks\\p{L}*|kpi|bnp|bni|gdp|cpi|arbeidsledighe\\p{L}*|unemployment rate|statsbudsjett\\p{L}*|forskrift\\p{L}*|lovforslag\\p{L}*|høring\\p{L}*|vedtak\\p{L}*|proposes|adopts|final rule|enforcement|charges|overtredelsesgebyr\\p{L}*|konsesjon\\p{L}*|tilbakekall\\p{L}*|konkurs\\p{L}*|bankruptcy|chapter 11|oppkjøp\\p{L}*|acquires?|to acquire|acquisition|fusjon\\p{L}*|merger|børsnoter\\p{L}*|ipo|kvartalsresultat\\p{L}*|sanksjon\\p{L}*|sanctions|tariffs?|toll(?:satser|økning\\p{L}*)|export controls?|eksportkontroll\\p{L}*|antitrust|etf (?:approval|approved)|approves? (?:spot )?\\p{L}* ?etfs?");
const MATERIAL_WEAK = word("rapport\\p{L}*|statistikk\\p{L}*|prisvekst\\p{L}*|boligpris\\p{L}*|kronekurs\\p{L}*|valuta\\p{L}*|eksport\\p{L}*|import(?:en|ert|erte|s)?|investering\\p{L}*|utlån\\p{L}*|kreditt\\p{L}*|kapitalkrav\\p{L}*|tilsyn\\p{L}*|advarer|warning|stability|stabilitet\\p{L}*|framework|rammeverk\\p{L}*|regulering\\p{L}*|regulation|earnings|quarterly results|kvartalstall\\p{L}*|revenue|guidance|layoffs?|oppsigelser|funding round|raises \\$[\\d.,]+|henter \\d[\\d ,.]* (?:mill|mrd)\\p{L}*|valuation|verdsatt|launch(?:es|ed)?|lanserer|unveils?|outage|data breach|hack(?:ed)?|exploit");
const NORWAY = word("norge|norges|norsk\\p{L}*|norway|norwegian|oslo børs|oljefondet|nbim|krone|kronen|equinor|dnb|stortinget|finanstilsynet|norges bank");

/**
 * Documented indirect Norwegian relevance. Each rule names the channel through which an
 * international event reaches Norwegian readers; an item that matches none is not relevant.
 * These are fixed editorial rules, not measurements of interest or demand.
 */
export const INDIRECT_RELEVANCE: readonly { basis: RelevanceBasis; pattern: RegExp; channel: string }[] = [
  { basis: "eea_regulation", channel: "EU rules apply in Norway through the EEA agreement",
    pattern: word("mica|dora|ai act|ki-forordning\\p{L}*|mifid\\p{L}*|psd[23]|csrd|gdpr|eøs|eea|digital euro|digital markets act|digital services act|esma|eba") },
  { basis: "global_monetary_policy", channel: "Fed, ECB and Bank of England decisions move the krone, Norwegian market rates and Norges Bank's room for manoeuvre",
    pattern: word("fomc|federal reserve|the fed|ecb|european central bank|bank of england|euro area|eurozone|eurosonen|federal funds rate|monetary policy|rate (?:decision|cut|hike)s?|interest rates?") },
  { basis: "global_markets_and_currency", channel: "Norwegian savers and the oil fund are invested in global equity, bond, currency and oil markets",
    pattern: word("s&p 500|nasdaq|dow jones|wall street|treasury yields?|treasuries|bond yields?|dollar|dollaren|usd|euro|euroen|brent|oil prices?|oljepris\\p{L}*|stock markets?|global markets?|tariffs?|recession") },
  { basis: "oil_fund_holding", channel: "among the largest equity holdings the Government Pension Fund Global reports",
    pattern: named("Apple|Microsoft|Nvidia|NVIDIA|Alphabet|Google|Amazon|Meta|Tesla|TSMC|Broadcom|ASML|Novo Nordisk|Berkshire Hathaway") },
  { basis: "technology_adoption", channel: "AI and cloud platforms that Norwegian companies and public bodies buy and build on",
    pattern: named("OpenAI|ChatGPT|Anthropic|Claude|Gemini|Copilot|Mistral|DeepMind|Llama|AWS|Azure") },
  { basis: "technology_adoption", channel: "AI and cloud infrastructure that Norwegian companies and public bodies buy and build on",
    pattern: word("large language models?|llms?|språkmodell\\p{L}*|ai models?|ai chips?|data cent(?:er|re)s?|datasenter\\p{L}*|semiconductors?|halvleder\\p{L}*") },
  { basis: "crypto_market", channel: "crypto assets traded by Norwegian investors on international venues",
    pattern: word("bitcoin|btc|ethereum|stablecoins?|usdc|solana|xrp|binance|coinbase|crypto assets?|digital assets?|kryptoaktiva|kryptovaluta\\p{L}*|crypto etfs?|bitcoin etfs?|spot etfs?") },
  { basis: "payments_and_fintech", channel: "payment and fintech providers that operate in the Norwegian market",
    pattern: named("Visa|Mastercard|Stripe|Klarna|PayPal|Apple Pay|Google Pay|Revolut|Adyen|SWIFT|SEPA|Wise") },
];

// Editorial areas. A keyword match shows the item is on topic; it does not measure authority.
const TOPICAL = word("fomc|federal reserve|central banks?|sentralbank\\p{L}*|pengepolit\\p{L}*|monetary policy|kunstig intelligens|ai|ki|krypto\\p{L}*|crypto\\p{L}*|bitcoin|ethereum|blokkjede\\p{L}*|blockchain|tokens?|stablecoins?|fintech|betaling\\p{L}*|payments?|aksje\\p{L}*|shares?|stocks?|equit(?:y|ies)|fond\\p{L}*|funds?|obligasjon\\p{L}*|bonds?|rente\\p{L}*|rates?|bank\\p{L}*|børs\\p{L}*|invest\\p{L}*|startups?|venture\\p{L}*|saas|software|cloud|halvleder\\p{L}*|semiconductors?|chips?|datasenter\\p{L}*|data cent(?:er|re)s?|økonomi\\p{L}*|econom\\p{L}*|inflasjon\\p{L}*|inflation|prisvekst\\p{L}*|prisindeks\\p{L}*|kpi|bnp|bni|gdp|cpi|valuta\\p{L}*|currenc(?:y|ies)|krone\\p{L}*|dollar\\p{L}*|eksport\\p{L}*|import(?:en|ert|erte|s)?|tariffs?|skatt\\p{L}*|avgift\\p{L}*|statsbudsjett\\p{L}*|finans\\p{L}*|financ\\p{L}*|kreditt\\p{L}*|utlån\\p{L}*|hvitvask\\p{L}*|amla|verdipapir\\p{L}*|securities|kapital\\p{L}*|capital|konjunktur\\p{L}*|nasjonalregnskap\\p{L}*|arbeidsledig\\p{L}*|lønn\\p{L}*|bolig\\p{L}*|markets?|marked\\p{L}*|olje\\p{L}*|oil|openai|chatgpt|anthropic|nvidia|llms?|språkmodell\\p{L}*");

const ROUTE_COMPARISON = word("vs\\.?|versus|sammenlign\\p{L}*|compared (?:to|with)|comparison");
const ROUTE_ACADEMY = word("hva er|hvordan|what is|how to|explained|explainer|forklart|guide\\p{L}*|slik fungerer");
const ROUTE_TOOL = word("kalkulator\\p{L}*|calculator");
const ROUTE_INTELLIGENCE = word("rapport\\p{L}*|report|survey|undersøkelse\\p{L}*|outlook|utsikter|statistikk\\p{L}*|financial stability|finansiell stabilitet|indeks\\p{L}*|index");

/** Existing topic, entity and cluster names, matched as whole words; short acronyms keep their case. */
function graphMatcher(terms: readonly string[]): (text: string) => string[] {
  const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const unique = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 3))].sort();
  const compiled = unique.map((term) => ({
    term,
    pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}])`, term.length <= 4 && term === term.toUpperCase() ? "u" : "iu"),
  }));
  return (text) => compiled.filter((c) => c.pattern.test(text)).map((c) => c.term);
}

export type DiscoveryOptions = {
  now: number;
  registry?: readonly SourceEntry[];
  knownSourceKeys?: ReadonlySet<string>;     // articles and candidates already processed
  knownTitleTokens?: readonly string[][];    // recent published titles, for event duplicates
  graphTerms?: readonly string[];            // existing topic, entity and cluster-seed names
  gscVisibility?: (candidate: { title: string; link: string }) => DemandSignal; // our own pages only
  external?: (candidate: { title: string; link: string }) => readonly ExternalSignal[]; // cached, measured signals
  minScore?: number;
};

export const DISCOVERY_MIN_SCORE = 0.7;
export const MAX_AGE_HOURS = 72;

export function discover(items: readonly DiscoveryItem[], options: DiscoveryOptions): Candidate[] {
  const registry = options.registry ?? SOURCE_REGISTRY;
  const minScore = options.minScore ?? DISCOVERY_MIN_SCORE;
  const inGraph = graphMatcher(options.graphTerms ?? []);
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
    const direct: RelevanceBasis[] = [
      ...(entry.source.norwegian ? ["norwegian_source" as const] : []),
      ...(has(text, NORWAY) ? ["norway_named" as const] : []),
    ];
    // A publisher's own name in its own headline says nothing about the subject.
    const own = `${entry.source.id} ${entry.source.name}`.toLowerCase();
    const graphMatches = inGraph(text).filter((term) => !own.includes(term.toLowerCase()));
    const indirect: RelevanceBasis[] = [
      ...new Set(INDIRECT_RELEVANCE.filter((rule) => has(text, rule.pattern)).map((rule) => rule.basis)),
      ...(graphMatches.length > 0 ? ["existing_coverage" as const] : []),
    ];
    const relevanceKind = direct.length > 0 ? "direct" : indirect.length > 0 ? "indirect" : "none";
    const relevanceBasis = relevanceKind === "direct" ? direct : indirect;
    const norwegianRelevance = relevanceKind === "direct" ? 1 : relevanceKind === "indirect" ? 0.8 : 0;
    const corroboration = new Set(prepared
      .filter((other) => other.source.id !== entry.source.id && corroborates(entry, other))
      .map((other) => other.source.id)).size;
    const topicalRelevance = has(text, TOPICAL) || graphMatches.length > 0 ? 1 : 0;
    const candidateRef = { title: entry.item.title, link: entry.item.link };
    const observed = options.gscVisibility?.(candidateRef) ?? null;
    const covered = (options.knownTitleTokens ?? []).some((known) => jaccard(entry.tokens, known) >= 0.6);
    const stale = Number.isFinite(ageHours) && ageHours > MAX_AGE_HOURS;
    const route: ContentRoute = covered ? "update"
      : has(entry.item.title, ROUTE_TOOL) ? "tool"
      : has(entry.item.title, ROUTE_COMPARISON) ? "comparison"
      : has(entry.item.title, ROUTE_ACADEMY) ? "academy"
      : materiality < 1 && has(entry.item.title, ROUTE_INTELLIGENCE) ? "market_intelligence"
      : stale && materiality > 0 && topicalRelevance > 0 ? "evergreen"
      : "news";

    if (materiality === 0) reasons.push("not_material");
    // A routine item needs a second source; a decision, rule or headline statistic stands alone.
    else if (materiality < 1 && corroboration === 0) reasons.push("routine_item_without_corroboration");
    if (topicalRelevance === 0) reasons.push("outside_editorial_areas");
    if (norwegianRelevance === 0) reasons.push("no_documented_norwegian_relevance");
    if (options.knownSourceKeys?.has(entry.key)) reasons.push("already_processed");
    if (covered) reasons.push("event_already_covered");
    // Secondary press alone is not evidence: it needs a second registered source.
    if (entry.source.kind === "secondary" && corroboration === 0) reasons.push("uncorroborated_secondary_source");

    // Demand, popularity and search interest are never part of the score: no invented signal.
    const score = Number((0.25 * freshness + 0.25 * materiality + 0.2 * norwegianRelevance +
      0.2 * entry.source.authority + 0.05 * Math.min(corroboration, 2) / 2 + 0.05 * topicalRelevance).toFixed(4));
    if (score < minScore) reasons.push("below_score");

    return {
      sourceKey: entry.key,
      eventKey: entry.tokens.join(" "),
      title: entry.item.title.trim(),
      link: entry.item.link,
      source: entry.source,
      publishedAt: Number.isFinite(entry.time) ? new Date(entry.time).toISOString() : "",
      ageHours: Number.isFinite(ageHours) ? Number(ageHours.toFixed(2)) : NaN,
      route,
      evidence: entry.source.kind === "primary" ? "primary_source" : "needs_primary_source",
      signals: {
        freshness, materiality, norwegianRelevance, relevanceKind, relevanceBasis,
        authority: entry.source.authority, corroboration, topicalRelevance, graphMatches,
        gscVisibility: observed ? "observed" : "unknown", marketDemand: "unknown",
        external: [...(options.external?.(candidateRef) ?? [])],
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
    const event = (c: Candidate) => ({ tokens: c.eventKey.split(" "), time: Date.parse(c.publishedAt) });
    if (kept.some((winner) => corroborates(event(candidate), event(winner)))) {
      candidate.reasons.push("same_event_as_stronger_source");
    } else if (candidate.reasons.length === 0) {
      kept.push(candidate);
    }
    candidate.qualified = candidate.reasons.length === 0;
  }
  return ranked.sort((a, b) => Number(b.qualified) - Number(a.qualified) || b.score - a.score ||
    a.sourceKey.localeCompare(b.sourceKey));
}

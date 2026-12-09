// Deterministic source contract. A source may feed discovery only when it is
// listed here as verified; anything else is ignored (fail closed). Evidence for
// every entry is in docs/ops/organic-growth/sources/.
export type SourceRights =
  | "open_licence"      // explicit reuse licence with attribution (NLOD, CC BY, public domain)
  | "reuse_with_source" // publisher permits reuse of its material with source credit
  | "link_only"         // copyright press: headline and link for discovery, own reporting only
  | "unverified";       // terms not confirmed from the publisher's own page: never auto-published

export type SourceEntry = {
  id: string;
  name: string;
  host: string;
  kind: "primary" | "secondary";
  authority: number;          // editorial judgement 0–1, not a measurement
  language: "no" | "en";
  norwegian: boolean;         // Norwegian publisher or authority
  rights: SourceRights;
  autoPublish: boolean;       // may back an automatically published news article
  areas: readonly string[];
};

export const SOURCE_REGISTRY: readonly SourceEntry[] = [
  { id: "norges-bank", name: "Norges Bank", host: "norges-bank.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "reuse_with_source", autoPublish: true, areas: ["norsk økonomi", "investering"] },
  { id: "ssb", name: "Statistisk sentralbyrå", host: "ssb.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "open_licence", autoPublish: true, areas: ["norsk økonomi"] },
  { id: "finanstilsynet", name: "Finanstilsynet", host: "finanstilsynet.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "unverified", autoPublish: false, areas: ["regulering", "fintech", "krypto"] },
  { id: "regjeringen", name: "Regjeringen.no", host: "regjeringen.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "unverified", autoPublish: false, areas: ["regulering", "norsk økonomi"] },
  { id: "sec", name: "U.S. Securities and Exchange Commission", host: "sec.gov", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "open_licence", autoPublish: true, areas: ["regulering", "krypto", "investering"] },
  { id: "ecb", name: "European Central Bank", host: "ecb.europa.eu", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["investering", "regulering"] },
  { id: "federal-reserve", name: "Federal Reserve Board", host: "federalreserve.gov", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "open_licence", autoPublish: true, areas: ["investering"] },
  // Secondary press: discovery and corroboration only. Never the sole basis for automatic publishing.
  { id: "e24", name: "E24", host: "e24.no", kind: "secondary", authority: 0.7, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["norsk økonomi", "investering"] },
  { id: "nrk", name: "NRK", host: "nrk.no", kind: "secondary", authority: 0.7, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["norsk økonomi"] },
  { id: "digi", name: "Digi.no", host: "digi.no", kind: "secondary", authority: 0.65, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["teknologi", "ai"] },
  { id: "tu", name: "Teknisk Ukeblad", host: "tu.no", kind: "secondary", authority: 0.65, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["teknologi"] },
  { id: "kode24", name: "Kode24", host: "kode24.no", kind: "secondary", authority: 0.6, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["teknologi", "ai"] },
  { id: "shifter", name: "Shifter", host: "shifter.no", kind: "secondary", authority: 0.6, language: "no", norwegian: true, rights: "link_only", autoPublish: false, areas: ["startup", "fintech"] },
  { id: "cnbc", name: "CNBC", host: "cnbc.com", kind: "secondary", authority: 0.65, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["investering"] },
  { id: "marketwatch", name: "MarketWatch", host: "marketwatch.com", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["investering"] },
  { id: "coindesk", name: "CoinDesk", host: "coindesk.com", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["krypto"] },
  { id: "the-block", name: "The Block", host: "theblock.co", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["krypto"] },
  { id: "techcrunch", name: "TechCrunch", host: "techcrunch.com", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["teknologi", "startup", "ai"] },
  { id: "the-verge", name: "The Verge", host: "theverge.com", kind: "secondary", authority: 0.55, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["teknologi"] },
  { id: "wired", name: "Wired", host: "wired.com", kind: "secondary", authority: 0.55, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["teknologi", "ai"] },
];

export function hostOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The registered source that owns a URL, matched on host or a subdomain of it. */
export function sourceForUrl(url: string, registry: readonly SourceEntry[] = SOURCE_REGISTRY): SourceEntry | null {
  const host = hostOf(url);
  if (!host) return null;
  return registry.find((s) => host === s.host || host.endsWith(`.${s.host}`)) ?? null;
}

// Deterministic source contract. A source may feed discovery only when it is
// listed here as verified; anything else is ignored (fail closed). Evidence for
// every entry is in docs/ops/organic-growth/sources/.
export type SourceRights =
  | "open_licence"      // explicit reuse licence with attribution (NLOD, CC BY, public domain)
  | "reuse_with_source" // publisher permits copying with source credit (not necessarily adaptation)
  | "link_only"         // copyright press: headline and link for discovery, own reporting only
  | "unverified";       // terms not confirmed from the publisher's own page: never auto-published

/**
 * The publisher's own reuse terms, quoted from the page named in termsUrl on verifiedOn.
 * They cover the publisher's own text on the listed paths only. Whatever the terms say,
 * Marketrends writes its own article, credits the source and never takes images, logos,
 * attachments or third-party material from the page.
 */
export type Licence = {
  name: string;
  termsUrl: string;
  verifiedOn: string;                  // date the page was read
  quote: string;                       // the operative sentence, verbatim
  attribution: string;                 // credit the terms ask for
  adaptation: boolean;                 // do the terms themselves allow altered copies?
  excludes: readonly string[];         // what the terms do not cover
  // Set only where the terms themselves require a licence link and a notice of changes in the credit.
  creditLicence?: { label: string; url: string };
  // How Marketrends uses the source when the terms do not allow altered copies.
  use?: string;
};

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
  licence?: Licence;          // required for autoPublish
  evidencePaths?: readonly string[]; // page paths the documented terms are applied to
};

export const SOURCE_REGISTRY: readonly SourceEntry[] = [
  { id: "norges-bank", name: "Norges Bank", host: "norges-bank.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "reuse_with_source", autoPublish: true, areas: ["norsk økonomi", "investering"], licence: { name: "Norges Bank – opphavsrett og ansvar", termsUrl: "https://www.norges-bank.no/Opphavsrett/", verifiedOn: "2026-12-18", quote: "forutsatt at ikke annet fremgår på Norges Banks nettsider (på grunn av tredjemanns rettigheter eller andre grunner) er det tillatt å kopiere materiale fra Norges Banks nettsider - både elektronisk og i papirform - dersom Norges Bank oppgis som kilde", attribution: "Norges Bank oppgis som kilde", adaptation: false, excludes: ["endringer i materialets innhold", "materiale med tredjemanns rettigheter", "gjengivelse av sedler (egne regler)", "bilder, logoer, figurer og nettdesign"], use: "Egen journalistisk omtale av verifiserte fakta fra pressemeldingen, med Norges Bank oppgitt som kilde og lenke til pressemeldingen. Bankens tekst kopieres eller bearbeides ikke; bilder, logoer, figurer og sedler gjengis ikke." }, evidencePaths: ["/aktuelt/nyheter/pressemeldinger/"] },
  { id: "ssb", name: "Statistisk sentralbyrå", host: "ssb.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "open_licence", autoPublish: true, areas: ["norsk økonomi"], licence: { name: "Creative Commons Navngivelse 4.0 Internasjonal (CC BY 4.0)", termsUrl: "https://www.ssb.no/diverse/lisens", verifiedOn: "2026-12-09", quote: "Innhold og layout på disse nettsidene er opphavsrettslig beskyttet. Vi benytter lisensen Creative Commons Navngivelse 4.0 Internasjonal (CC BY 4.0).", attribution: "Statistisk sentralbyrå eller SSB, helst med lenke til ssb.no, lenke til lisensen og merking av endringer", adaptation: true, excludes: ["bilder (kan ikke gjenbrukes av andre enn SSB)", "materiale fra andre rettighetshavere"], creditLicence: { label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.no" } }, evidencePaths: ["/"] },
  { id: "finanstilsynet", name: "Finanstilsynet", host: "finanstilsynet.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "unverified", autoPublish: false, areas: ["regulering", "fintech", "krypto"] },
  { id: "regjeringen", name: "Regjeringen.no", host: "regjeringen.no", kind: "primary", authority: 1, language: "no", norwegian: true, rights: "unverified", autoPublish: false, areas: ["regulering", "norsk økonomi"] },
  { id: "sec", name: "U.S. Securities and Exchange Commission", host: "sec.gov", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "open_licence", autoPublish: true, areas: ["regulering", "krypto", "investering"], licence: { name: "SEC – dissemination notice (public information)", termsUrl: "https://www.sec.gov/about/privacy-information", verifiedOn: "2026-12-09", quote: "Information presented on sec.gov is considered public information and may be copied or further distributed by users of the web site without the SEC's permission. Please consider appropriate citation to the SEC as the source.", attribution: "SEC cited as the source", adaptation: true, excludes: ["the SEC seal, logos and artwork", "SEC and EDGAR trademarks", "exhibits and filings written by third parties"] }, evidencePaths: ["/newsroom/press-releases", "/news/press-release"] },
  { id: "ecb", name: "European Central Bank", host: "ecb.europa.eu", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["investering", "regulering"] },
  { id: "federal-reserve", name: "Federal Reserve Board", host: "federalreserve.gov", kind: "primary", authority: 0.95, language: "en", norwegian: false, rights: "open_licence", autoPublish: true, areas: ["investering"], licence: { name: "Federal Reserve Board – website disclaimer (public domain)", termsUrl: "https://www.federalreserve.gov/disclaimer.htm", verifiedOn: "2026-12-09", quote: "Unless otherwise indicated, information on Board's website is in the public domain and may be copied and distributed without permission. Please cite to the Board as the source of the information.", attribution: "the Board cited as the source", adaptation: true, excludes: ["photos, graphics and other material identified with a non-Board source", "Board seals, logos and insignia"] }, evidencePaths: ["/newsevents/pressreleases"] },
  // International primary sources: authoritative for their own decisions and announcements.
  // Reuse terms are not confirmed, so they inform discovery and an editor, never automatic publishing.
  { id: "bank-of-england", name: "Bank of England", host: "bankofengland.co.uk", kind: "primary", authority: 0.9, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["investering", "regulering"] },
  { id: "nvidia-newsroom", name: "Nvidia", host: "nvidianews.nvidia.com", kind: "primary", authority: 0.8, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["ai", "teknologi"] },
  { id: "microsoft-news", name: "Microsoft", host: "news.microsoft.com", kind: "primary", authority: 0.8, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["ai", "teknologi"] },
  { id: "google-blog", name: "Google", host: "blog.google", kind: "primary", authority: 0.8, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["ai", "teknologi"] },
  { id: "openai-news", name: "OpenAI", host: "openai.com", kind: "primary", authority: 0.8, language: "en", norwegian: false, rights: "unverified", autoPublish: false, areas: ["ai"] },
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
  { id: "bloomberg", name: "Bloomberg", host: "bloomberg.com", kind: "secondary", authority: 0.7, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["investering"] },
  { id: "financial-times", name: "Financial Times", host: "ft.com", kind: "secondary", authority: 0.7, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["investering"] },
  { id: "ars-technica", name: "Ars Technica", host: "arstechnica.com", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["teknologi", "ai"] },
  { id: "sifted", name: "Sifted", host: "sifted.eu", kind: "secondary", authority: 0.6, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["startup", "fintech"] },
  { id: "tech-eu", name: "Tech.eu", host: "tech.eu", kind: "secondary", authority: 0.55, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["startup"] },
  { id: "cointelegraph", name: "Cointelegraph", host: "cointelegraph.com", kind: "secondary", authority: 0.5, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["krypto"] },
  { id: "decrypt", name: "Decrypt", host: "decrypt.co", kind: "secondary", authority: 0.5, language: "en", norwegian: false, rights: "link_only", autoPublish: false, areas: ["krypto"] },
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

/** True when the page sits under a path the source's documented terms are applied to. */
export function inDocumentedScope(url: string, source: SourceEntry): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return (source.evidencePaths ?? []).some((prefix) => path.startsWith(prefix.toLowerCase()));
  } catch {
    return false;
  }
}

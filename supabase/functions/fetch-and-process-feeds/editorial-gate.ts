// V1 editorial publishing gate for automatically generated news. It runs after
// the existing publish-eligibility limits and can only make the outcome
// stricter. The model's own quality score never authorises publication, and a
// number that also appears in the source is not treated as a verified fact.
import { inDocumentedScope, type SourceEntry } from "./source-registry.ts";

export type GateDecision = "PUBLISH" | "REVIEW_REQUIRED" | "REJECT";

export type GateInput = {
  source: SourceEntry | null;
  sourceUrl: string;
  sourceReachable: boolean;          // source page answered 200 within this run
  sourcePublishedAt: string;
  evidence: string;                  // source text the article was written from
  title: string;
  slug: string;
  slugTaken: boolean;
  metaDescription: string;
  content: string;
  archivedSources: readonly string[];
  articleType: string;
  knownTopicOrEntityMatches: number; // existing graph nodes named in the article
  semanticAvailable: boolean;
  semanticDecision: string;          // "unique" | "merge" | "duplicate" | "unavailable"
  evergreenTitleConflict: boolean;   // an evergreen page already answers this intent
  legacyEligible: boolean;           // evaluatePublishEligibility passed
  attemptReserved: boolean;          // budget ledger reserved this attempt
  autoPublishSwitch: boolean;
  now: number;
};

/**
 * What the gate actually established. A matching number is never called verification on its
 * own: a figure counts as verified source evidence only when its unit, size, period, direction
 * and subject all agree with one passage of the source text.
 */
export type GateAssessment = {
  verifiedSourceEvidence: string[];   // figure claims matched against the source on all five points
  structuralValidation: string[];     // failed format, limit, source and duplicate checks
  unverifiedClaims: string[];         // factual claims the source text does not support
  editorialJudgement: string[];       // points only an editor can settle
  // Statements without a figure, a year or a sensitive term are not checked by any rule here;
  // a name or a mention of Norway found in the source does not verify what is said about it.
  notMachineVerified: "non_numeric_claims";
};
export type GateResult = { decision: GateDecision; reject: string[]; review: string[]; assessment: GateAssessment };

type Lang = "no" | "en";
type Unit = "percent" | "pp" | "NOK" | "USD" | "EUR" | "GBP" | "count";
export type Figure = { value: number; unit: Unit; scaled: boolean; sentence: number; label: string; amountRole: "change" | "level" | "unknown" };

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const word = (alternatives: string, flags = "iu") => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, flags);
const plain = (text: string) => text.replace(/https?:\/\/\S+/g, " ").replace(/[#*_>`]+/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

export function sentences(text: string): string[] {
  return plain(text).split(/\n+|(?<=[.!?:])\s+(?=[\p{Lu}"«(])/u).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** "1 250,5" and "1.250,5" in Norwegian, "1,250.5" in English; a lone "4.5" in Norwegian text reads as 4,5. */
function toNumber(raw: string, lang: Lang): number {
  let s = raw.replace(/[\s\u00a0\u202f]/g, "");
  const dec = lang === "no" ? "," : ".";
  const thou = lang === "no" ? "." : ",";
  const parts = s.split(thou);
  if (parts.length > 1) {
    const groups = parts.slice(1).map((part, i) => (i === parts.length - 2 ? part.split(dec)[0] : part));
    if (groups.every((group) => /^\d{3}$/.test(group ?? ""))) s = parts.join("");
    else if (parts.length === 2 && !s.includes(dec)) s = parts.join(dec);
    else return NaN;
  }
  return s.split(dec).length > 2 ? NaN : Number(s.replace(dec, "."));
}

const MONTHS: readonly [string, RegExp][] = [
  ["m1", /^jan/], ["m2", /^feb/], ["m3", /^mar(?:s|ch)?$/], ["m4", /^apr/], ["m5", /^ma[iy]$/], ["m6", /^jun/],
  ["m7", /^jul/], ["m8", /^aug/], ["m9", /^sep/], ["m10", /^o[ck]t/], ["m11", /^nov/], ["m12", /^de[sc]/],
];
const MONTH_WORD = word("januar\\p{L}*|februar\\p{L}*|mars|march|april|mai|may|jun[ie]|jul[iy]|august|september|oktober|october|november|desember|december");
const QUARTER = /(?<![\p{L}\p{N}])(?:q([1-4])|([1-4])\.\s?kvartal|(første|andre|tredje|fjerde|first|second|third|fourth) (?:kvartal|quarter))/giu;
const QUARTER_NAME: Record<string, string> = { første: "1", first: "1", andre: "2", second: "2", tredje: "3", third: "3", fjerde: "4", fourth: "4" };

/** Years, months and quarters a passage names. */
function periods(text: string): Set<string> {
  const found = new Set<string>(text.match(/(?<![\d.,])(?:19|20)\d{2}(?![\d%])/g) ?? []);
  for (const token of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (!MONTH_WORD.test(token)) continue;
    const month = MONTHS.find(([, pattern]) => pattern.test(token));
    if (month) found.add(month[0]);
  }
  for (const m of text.matchAll(QUARTER)) found.add(`q${m[1] ?? m[2] ?? QUARTER_NAME[(m[3] ?? "").toLowerCase()]}`);
  return found;
}

const UP = word("steg|stiger|stige|økte|øker|øke|økning\\p{L}*|opp|oppgang\\p{L}*|vekst\\p{L}*|vokste|høyere|hevet|hever|heving\\p{L}*|rose|rises?|rising|increased?|increases|up|raised?|raises|higher|grew|grow(?:s|th)|gain(?:s|ed)?|climbed|jumped");
const DOWN = word("falt|faller|falle|fall|sank|synker|ned|nedgang\\p{L}*|lavere|kuttet|kutter|kutt\\p{L}*|senket|senker|redusert\\p{L}*|svekket|fell|falls?|falling|decreased?|decreases|declined?|declines|down|cuts?|lowered|lowers|lower|dropped|drops?|slid|shrank|reduced");
const FLAT = word("uendret|unchanged|holdt|holder|held|holds|stabil\\p{L}*|steady");
function directions(text: string): Set<string> {
  return new Set([UP.test(text) ? "up" : "", DOWN.test(text) ? "down" : "", FLAT.test(text) ? "flat" : ""].filter(Boolean));
}

// Subjects that mean the same thing in a Norwegian article and an English source.
const CONCEPTS: readonly [string, RegExp][] = [
  ["inflation", /^(inflasjon|kjerneinflasjon|prisvekst|kpi|konsumpris|inflation|cpi|consumer|prices?$|prisene$)/],
  ["rate", /^(rente|styringsrent|rate$|rates$|interest|policy)/], ["gdp", /^(bnp|bni|gdp|bruttonasjonal|output)/],
  ["unemployment", /^(arbeidsledig|ledighet|unemploy|jobless)/], ["wages", /^(lønn|wage|pay$|earnings$)/],
  ["revenue", /^(omsetning|inntekt|revenue|sales|turnover)/], ["profit", /^(overskudd|resultat|profit|income|tap$|loss)/],
  ["penalty", /^(bot$|bøte|gebyr|overtredelsesgebyr|fine[sd]?$|penalt)/], ["shares", /^(aksje|kurs|share|stock|equit)/],
  ["housing", /^(bolig|house|home|housing)/], ["trade", /^(eksport|import|handel|export|trade)/], ["tariff", /^(toll|tariff)/],
  ["oil", /^(olje|oil|brent|gass|gas$)/], ["lending", /^(utlån|lån|kreditt|lending|loan|credit)/], ["debt", /^(gjeld|debt)/],
  ["capital", /^(kapital|capital|egenkapital)/], ["growth", /^(vekst|growth)/], ["staff", /^(ansatt|årsverk|stilling|employee|staff|jobs?$|worker)/],
  ["customers", /^(kunde|bruker|customer|user|client)/], ["investment", /^(invest|funding|finansiering|emisjon|kapitalinnhent|raise)/],
  ["valuation", /^(verdsett|verdsatt|verdi$|valuation|valued|worth)/], ["bonds", /^(obligasjon|statsrente|bond|treasur|yield)/],
  ["returns", /^(avkastning|return)/], ["fund", /^(fond|fund)/], ["currency", /^(krone|valuta|dollar|euro|currenc|exchange)/],
  ["budget", /^(budsjett|budget|bevilg|spending|utgift)/], ["tax", /^(skatt|avgift|tax|duty)/], ["market", /^(marked|børs|market|index|indeks)/],
];
const NOT_A_SUBJECT = new Set(("prosent prosentpoeng percent basispunkt basispunkter milliard milliarder million millioner billion kroner dollar " +
  "ifølge opplyser skriver melder uttaler samme siste forrige denne dette disse fjor that this with from have were which their about " +
  "ingress bakgrunn kontekst konsekvenser norsk samt blant under over mellom etter siden fordi også mens eller hvor hadde være blir ble " +
  "since after before during while than more most last year month months året måned måneder kvartal quarter").split(" "));
function subjects(text: string): Set<string> {
  const found = new Set<string>();
  for (const token of text.toLowerCase().match(/[\p{L}&]{3,}/gu) ?? []) {
    if (NOT_A_SUBJECT.has(token) || MONTH_WORD.test(token) || UP.test(token) || DOWN.test(token) || FLAT.test(token)) continue;
    const concept = CONCEPTS.find(([, pattern]) => pattern.test(token));
    if (concept) found.add(`#${concept[0]}`);
    else if (token.length >= 5) found.add(token.slice(0, 5));
  }
  return found;
}

const PCT = "%|prosentpoeng|prosentenheter|prosent|percentage points?|per cent|percent|pct|basispunkt(?:er)?|basis points?|bps";
const SCALE = "milliard(?:er)?|mrd\\.?|million(?:er)?|mill\\.?|mnok|billion(?:er)?|bn|trillion|tusen|thousand";
const CURRENCY = "kroner|kr|nok|usd|dollar|euro|eur|pund|pounds?|gbp";
const FIGURE = new RegExp(
  `(?<![\\p{L}\\p{N}.,\\-–])(?:(NOK|USD|EUR|GBP|US\\$|[$€£])\\s?)?((?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?:[.,]\\d+)*)` +
  `(?:\\s?(${PCT})(?![\\p{L}])|\\s?(${SCALE})(?![\\p{L}]))?(?:\\s(?:amerikanske |norske |us )?(${CURRENCY})(?![\\p{L}]))?`, "giu");
const SCALES: Record<Lang, [RegExp, number][]> = {
  no: [[/^milliard|^mrd/, 1e9], [/^billion/, 1e12], [/^million|^mill|^mnok/, 1e6], [/^tusen/, 1e3]],
  en: [[/^billion|^bn/, 1e9], [/^trillion/, 1e12], [/^million|^mill/, 1e6], [/^thousand/, 1e3]],
};
const currencyOf = (raw: string): Unit | null => {
  const c = raw.toLowerCase();
  return /^(nok|kr|kroner|mnok)$/.test(c) ? "NOK" : /^(usd|us\$|\$|dollar)$/.test(c) ? "USD" : /^(eur|euro|€)$/.test(c) ? "EUR"
    : /^(gbp|£|pund|pounds?)$/.test(c) ? "GBP" : null;
};

/**
 * Every figure in a text with its unit and size. With claimsOnly, plain small integers, years
 * and days of the month are left out: they are not quantitative claims.
 */
export function figures(text: string, lang: Lang, claimsOnly = false): Figure[] {
  const out: Figure[] = [];
  sentences(text).forEach((sentence, index) => {
    for (const m of sentence.matchAll(FIGURE)) {
      const [, prefix, rawNumber, pct, scale, suffix] = m;
      const base = toNumber(rawNumber ?? "", lang);
      if (!Number.isFinite(base)) continue;
      const scaleWord = (scale ?? "").toLowerCase();
      const factor = scaleWord ? SCALES[lang].find(([pattern]) => pattern.test(scaleWord))?.[1] ?? NaN : 1;
      if (!Number.isFinite(factor)) continue;
      const pctWord = (pct ?? "").toLowerCase();
      let unit: Unit = "count";
      let value = base * factor;
      if (pctWord) {
        if (/^(basis|bps)/.test(pctWord)) { unit = "pp"; value = base / 100; }
        else unit = /^(prosentpoeng|prosentenheter|percentage)/.test(pctWord) ? "pp" : "percent";
      } else {
        unit = currencyOf(prefix ?? "") ?? currencyOf(suffix ?? "") ?? (scaleWord === "mnok" ? "NOK" : "count");
      }
      const bare = unit === "count" && factor === 1;
      if (claimsOnly && bare) {
        const after = sentence.slice((m.index ?? 0) + m[0].length);
        const before = sentence.slice(0, m.index ?? 0);
        const integer = Number.isInteger(base);
        const year = integer && base >= 1900 && base <= 2100 && !/[\s\u00a0]/.test(rawNumber ?? "");
        const day = integer && base <= 31 && (/^\.?\s?\p{L}+/u.test(after) && MONTH_WORD.test(after.match(/\p{L}+/u)?.[0] ?? "") ||
          MONTH_WORD.test(before.match(/(\p{L}+)\s*$/u)?.[1] ?? ""));
        const ordinal = /^\.\s?(kvartal|halvår|plass|gang)/i.test(after);
        if (year || day || ordinal || (integer && base < 10)) continue;
      }
      value = Number(value.toPrecision(12));
      // Bind each amount to its own clause: "increased by 15 ... to 208" contains
      // a change and a level, not two interchangeable figures with the same direction.
      const before = sentence.slice(0, m.index ?? 0);
      const amountRole = !pctWord && (factor !== 1 || currencyOf(prefix ?? "") || currencyOf(suffix ?? ""))
        ? /(?:\btil|\bfra|\bto|\bat|\bfrom)\s+(?:(?:om lag|rundt|cirka|about|approximately)\s+)?$/iu.test(before)
          ? "level" : /(?:\bmed|\bby)\s+(?:(?:om lag|rundt|cirka|about|approximately)\s+)?$/iu.test(before) || directions(before).size > 0 ? "change" : "unknown"
        : "unknown";
      out.push({ value, unit, scaled: factor !== 1, sentence: index, label: `${value} ${unit}`, amountRole });
    }
  });
  return out;
}

const isMoney = (unit: Unit) => unit === "NOK" || unit === "USD" || unit === "EUR" || unit === "GBP";
/** Same size and the same kind of unit. An amount written without its currency may match a source amount. */
const sameQuantity = (claim: Figure, source: Figure) => claim.value === source.value &&
  (claim.unit === source.unit || (claim.unit === "count" && claim.scaled && isMoney(source.unit)));

export type FigureCheck = { verified: string[]; unsupported: string[]; unit: string[]; period: string[]; direction: string[]; context: string[] };

/** Checks every quantitative claim in the article against one passage of the source text. */
export function checkFigures(article: string, evidence: string, evidenceLang: Lang, impliedYears: readonly string[] = []): FigureCheck {
  const result: FigureCheck = { verified: [], unsupported: [], unit: [], period: [], direction: [], context: [] };
  const claimSentences = sentences(article);
  const sourceSentences = sentences(evidence);
  // "økte om lag 15 milliarder, til om lag 208 milliarder kroner": an amount written without its
  // currency takes the one currency the same source sentence states for its other amounts.
  const sourceFigures = figures(evidence, evidenceLang).map((figure, _, all) => {
    if (figure.unit !== "count" || !figure.scaled) return figure;
    const stated = new Set(all.filter((f) => f.sentence === figure.sentence && isMoney(f.unit)).map((f) => f.unit));
    return stated.size === 1 ? { ...figure, unit: [...stated][0] } : figure;
  });
  const add = (list: string[], label: string) => { if (!list.includes(label)) list.push(label); };
  for (const claim of figures(article, "no", true)) {
    const matches = sourceFigures.filter((f) => sameQuantity(claim, f));
    if (matches.length === 0) {
      // The digits may appear in the source with another unit or size: that is a different fact.
      const sameDigits = sourceFigures.some((f) => String(f.value).replace(/0+$/, "").replace(".", "") === String(claim.value).replace(/0+$/, "").replace(".", "") ||
        f.value === claim.value);
      add(sameDigits ? result.unit : result.unsupported, claim.label);
      continue;
    }
    const sentence = claimSentences[claim.sentence] ?? "";
    const wantPeriods = [...periods(sentence)].filter((p) => !impliedYears.includes(p));
    const wantDirections = [...directions(sentence)];
    const wantSubjects = subjects(sentence);
    const failed = new Set<"period" | "direction" | "context">();
    let passed = false;
    for (const match of matches) {
      const here = sourceSentences[match.sentence] ?? "";
      const around = [sourceSentences[match.sentence - 1] ?? "", here, sourceSentences[match.sentence + 1] ?? ""].join(" ");
      const gotPeriods = periods(around);
      // The sentence with the figure decides. Only when it names no direction or no shared subject
      // (a statistic split over sentences, an inserted definition) do its two neighbours count,
      // and then the subject must be a shared concept, not a chance word.
      const stated = directions(here);
      const gotDirections = stated.size > 0 ? stated : directions(around);
      const gotSubjects = subjects(here);
      const nearConcepts = [...subjects(around)].filter((s) => s.startsWith("#"));
      const periodOk = wantPeriods.every((p) => gotPeriods.has(p));
      const directionOk = wantDirections.every((d) => gotDirections.has(d));
      const roleOk = claim.amountRole === "unknown" || claim.amountRole === match.amountRole;
      const contextOk = roleOk && ([...wantSubjects].some((s) => gotSubjects.has(s)) || nearConcepts.some((s) => wantSubjects.has(s)));
      if (periodOk && directionOk && contextOk) { passed = true; break; }
      if (!periodOk) failed.add("period");
      if (!directionOk) failed.add("direction");
      if (!contextOk) failed.add("context");
    }
    if (passed) add(result.verified, claim.label);
    else for (const kind of failed) add(result[kind], claim.label);
  }
  return result;
}

const ADVICE = /(kjøpsanbefaling|salgsanbefaling|bør (?:du |man |investorer )?(?:kjøpe|selge)|vi anbefaler|anbefaler (?:å )?(?:kjøp|salg)|garantert avkastning|risikofri|sikker gevinst|kursmål)/i;
const HEDGED = /(ifølge|opplyser|skriver|melder|i en pressemelding|uttaler)/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Legal, regulatory and sensitive financial statements. Each needs the same kind of statement
 * in the source text (Norwegian or English) and every named party in the source.
 */
const SENSITIVE: readonly { id: string; claim: RegExp; source: RegExp }[] = [
  { id: "penalty", claim: word("overtredelsesgebyr\\p{L}*|gebyr\\p{L}*|bot|boten|bøter|bøtelagt"), source: /overtredelsesgebyr|gebyr|\bbot\b|bøte|\bfine[sd]?\b|penalt/i },
  { id: "charges", claim: word("tiltal\\p{L}*|siktet|siktelse\\p{L}*|anklag\\p{L}*"), source: /tiltal|sikte|anklag|charg|indict|alleg/i },
  { id: "conviction", claim: word("dømt|dom|dommen|domfelt\\p{L}*"), source: /dømt|\bdom\b|dommen|domfel|convict|sentenc|judg|guilty/i },
  { id: "fraud", claim: word("svindel\\p{L}*|bedrageri\\p{L}*|markedsmanipul\\p{L}*|innsidehandel\\p{L}*|hvitvask\\p{L}*"), source: /svindel|bedrageri|manipul|innsidehandel|hvitvask|fraud|insider trading|launder/i },
  { id: "lawsuit", claim: word("søksmål\\p{L}*|saksøk\\p{L}*"), source: /søksmål|saksøk|lawsuit|\bsue[sd]?\b|complaint|litigation/i },
  { id: "sanction", claim: word("sanksjon\\p{L}*"), source: /sanksjon|sanction/i },
  { id: "insolvency", claim: word("konkurs\\p{L}*|insolven\\p{L}*|mislighold\\p{L}*"), source: /konkurs|insolven|mislighold|bankrupt|chapter 11|default/i },
  { id: "ban", claim: word("forbud\\p{L}*|forbyr|forbudt"), source: /forbud|forbyr|\bban(?:s|ned)?\b|prohibit/i },
  { id: "decision", claim: word("vedtak\\p{L}*|vedtatt|vedtok|pålegg\\p{L}*|pålagt"), source: /vedtak|vedtatt|vedtok|pålegg|pålagt|adopt|\border|approv|final rule|decision|decided/i },
  { id: "licence", claim: word("konsesjon\\p{L}*|tilbakekall\\p{L}*"), source: /konsesjon|tilbakekall|licen[cs]e|authori[sz]ation|revok|withdraw/i },
  { id: "in_force", claim: word("trer i kraft|i kraft fra|ikrafttredelse\\p{L}*|frist|fristen"), source: /kraft|frist|effective|into force|deadline|compliance date/i },
  { id: "investigation", claim: word("granskning\\p{L}*|gransker|etterforsk\\p{L}*"), source: /gransk|etterforsk|investigat|\bprobe/i },
  { id: "layoffs", claim: word("oppsigelse\\p{L}*|sier opp|permitter\\p{L}*|nedbeman\\p{L}*"), source: /oppsig|sier opp|permitter|nedbeman|layoff|job cuts|redundan/i },
  { id: "writedown", claim: word("nedgrader\\p{L}*|resultatvarsel\\p{L}*|nedskriv\\p{L}*"), source: /nedgrader|resultatvarsel|nedskriv|downgrad|profit warning|write-?down|impairment/i },
  { id: "takeover", claim: word("oppkjøp\\p{L}*|kjøper opp|fusjon\\p{L}*"), source: /oppkjøp|kjøper|fusjon|acqui|merger|takeover/i },
];
const GENERIC_NAMES = new Set(["Norge", "Europa", "EU", "EØS", "USA", "Norden", "Ifølge", "Bakgrunn", "Ingress", "Konsekvenser", "Norsk"]);

/** Proper names in a sentence: capitalised words after the first, and a first word that is an acronym or starts a longer name. */
function namedParties(sentence: string): string[] {
  const tokens = sentence.match(/[\p{L}\p{N}&][\p{L}\p{N}&.\-]*/gu) ?? [];
  const capital = (t: string | undefined) => !!t && /^\p{Lu}/u.test(t);
  return [...new Set(tokens.filter((token, i) => {
    const clean = token.replace(/[.\-]+$/, "");
    if (clean.length < 2 || !capital(clean) || GENERIC_NAMES.has(clean) || MONTH_WORD.test(clean)) return false;
    return i > 0 || (clean.length >= 2 && clean === clean.toUpperCase()) || capital(tokens[1]);
  }).map((t) => t.replace(/[.\-]+$/, "").replace(/s$/, "")))];
}

/** Sensitive statements the source text does not carry. */
export function unverifiedSensitiveClaims(article: string, evidence: string, sourceName: string): string[] {
  const haystack = `${evidence} ${sourceName}`.toLowerCase();
  const out: string[] = [];
  for (const sentence of sentences(article)) {
    for (const kind of SENSITIVE) {
      if (!kind.claim.test(sentence)) continue;
      const missing = kind.source.test(evidence) ? namedParties(sentence).filter((name) => !haystack.includes(name.toLowerCase())) : ["*"];
      if (missing.length > 0) {
        const label = missing[0] === "*" ? kind.id : `${kind.id}:${missing.slice(0, 3).join("|")}`;
        if (!out.includes(label)) out.push(label);
      }
    }
  }
  return out;
}

/**
 * Statements a source must carry before an article may make them: analyst views, forecasts,
 * trends, drawn-down savings and causes. Each is checked against the source text; a cause also
 * needs a source sentence that states a cause about the same subject.
 */
const CAUSE = "skyldes|skyldtes|som følge av|på grunn av|fører til|førte til|medfør\\p{L}*|bidro til|bidrar til|drevet av|trukket (?:opp|ned) av|tilskrives|forårsak\\p{L}*|because|due to|driven by|caused by|as a result of|reflecting";
const UNDOCUMENTED: readonly { id: string; claim: RegExp; source: RegExp }[] = [
  { id: "analyst_view", claim: word("analytiker\\p{L}*|eksperter\\p{L}*|økonomer\\p{L}*|observatører\\p{L}*|markedsaktører\\p{L}*"), source: /analytiker|ekspert|økonomer|økonomene|observatør|markedsaktør|analyst|expert|economist/i },
  { id: "forecast", claim: word("prognose\\p{L}*|forvent\\p{L}*|ventes|ventet|anslås|spår|trolig|sannsynligvis"), source: /prognos|forvent|\bvente[st]\b|ansl[åa]|anslag|forecast|expect|project|outlook|likely/i },
  { id: "trend", claim: word("trend\\p{L}*|tendens\\p{L}*"), source: /trend|tendens/i },
  { id: "savings_drawdown", claim: word("oppspart\\p{L}*|sparereserve\\p{L}*|sparepenger\\p{L}*|tære\\p{L}*|tæres|buffer\\p{L}*"), source: /oppspart|sparereserve|sparepenger|tære|buffer|drawn? down|savings buffer/i },
];
export function undocumentedClaims(article: string, evidence: string): string[] {
  const out: string[] = [];
  const causal = word(CAUSE);
  const sourceCauses = sentences(evidence).filter((s) => causal.test(s)).map((s) => subjects(s));
  for (const sentence of sentences(article)) {
    for (const kind of UNDOCUMENTED) {
      if (kind.claim.test(sentence) && !kind.source.test(evidence) && !out.includes(kind.id)) out.push(kind.id);
    }
    if (causal.test(sentence)) {
      const want = subjects(sentence);
      if (!sourceCauses.some((got) => [...want].some((s) => got.has(s))) && !out.includes("cause")) out.push("cause");
    }
  }
  return out;
}

/**
 * Forms a Norwegian article uses for a name that an English-language source writes differently.
 * A name counts as carried by the source when the source has the name or one of these forms.
 */
const NAME_ALIASES: Readonly<Record<string, readonly string[]>> = {
  ki: ["ai", "artificial intelligence"], bnp: ["gdp", "bruttonasjonalprodukt"], bni: ["gni", "bruttonasjonalinntekt"],
  kpi: ["cpi", "konsumprisindeks", "consumer price"], fn: ["un", "united nations"], esb: ["ecb", "european central bank"],
  fed: ["federal reserve"], kongressen: ["congress"], senatet: ["senate"], høyesterett: ["supreme court"],
  finansdepartementet: ["treasury", "finance ministry", "ministry of finance"], europakommisjonen: ["european commission"],
  europaparlamentet: ["european parliament"], verdensbanken: ["world bank"], pengefondet: ["imf", "monetary fund"],
  kina: ["china", "chinese"], storbritannia: ["britain", "british", "united kingdom", "uk"], tyskland: ["germany", "german"],
  frankrike: ["france", "french"], russland: ["russia"], ukraina: ["ukraine"], sverige: ["sweden", "swedish"], danmark: ["denmark", "danish"],
  midtøsten: ["middle east"], hvite: ["white house"], wall: ["wall street"],
};
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Is this name, a Norwegian inflection of it or a documented alias present in the source text? */
function nameCarried(name: string, haystack: string): boolean {
  const lower = name.toLowerCase();
  const stem = lower.length >= 7 ? lower.replace(/(?:ene|ens|ets|en|et)$/u, "") : lower;
  return [lower, stem, ...(NAME_ALIASES[lower] ?? [])].some((form) => form.length >= 5 ? haystack.includes(form) : word(escapeRe(form)).test(haystack));
}
/** The headline line and ingress of an article: everything before its first sub-heading. */
/** Marks the gate revision that carries the named-party and Norwegian-attribution checks. */
export const GATE_VERSION = "gate-2026-12-19-named-party-attribution";
export const leadOf = (content: string) => content.split(/^###\s/m)[0] ?? "";

/**
 * Persons, companies and institutions named in the headline, description or lead that the
 * source text does not name. A sentence's first word is skipped unless it is an acronym, and
 * the capitalised part of a compound ("Binance-sjef") is the name. Absence sends the article
 * to an editor; presence is not verification of what the article says about that party.
 */
export function unverifiedNamedParties(title: string, description: string, lead: string, evidence: string, source: SourceEntry | null): string[] {
  const haystack = `${evidence} ${source?.name ?? ""} ${source?.id ?? ""} ${source?.host ?? ""}`.toLowerCase();
  const out: string[] = [];
  for (const sentence of sentences(`${title}\n${description}\n${lead}`)) {
    const first = sentence.match(/[\p{L}\p{N}&][\p{L}\p{N}&.\-]*/u)?.[0]?.replace(/[.\-]+$/, "") ?? "";
    for (const token of namedParties(sentence)) {
      for (const name of token.split("-").filter((part) => /^\p{Lu}/u.test(part) && part.length >= 2 && !GENERIC_NAMES.has(part))) {
        const leading = first === token || first === `${token}s`;
        if (leading && name !== name.toUpperCase()) continue;
        if (!nameCarried(name, haystack) && !out.includes(name)) out.push(name);
      }
    }
  }
  return out;
}

const NORWAY_CLAIM = word("norge\\p{L}*|norsk\\p{L}*|nordm[ae]nn\\p{L}*");
const NORWAY_IN_SOURCE = /norw(?:ay|egian)|norge|norsk|nordm[ae]nn|\boslo\b/i;
// Wording that marks a sentence as Marketrends' own analysis of consequences for Norway.
const NORWEGIAN_CONTEXT = word("betyr|betydning\\p{L}*|påvirk\\p{L}*|konsekvens\\p{L}*|relevan\\p{L}*|implikasjon\\p{L}*|ringvirkning\\p{L}*");

/**
 * Where the headline, description or lead ties the event to Norway although the source is not
 * Norwegian and its text never mentions Norway. A sentence worded as analysis of consequences
 * for Norway is context, not attribution, and is left to the "Norsk kontekst" check. A source
 * that does mention Norway is not proof that the attribution is right; that stays unverified.
 */
export function unsupportedNorwegianAttribution(title: string, description: string, lead: string, evidence: string, source: SourceEntry | null): string[] {
  if (source?.norwegian === true || NORWAY_IN_SOURCE.test(evidence)) return [];
  const attributed = (text: string) => sentences(text).some((s) => NORWAY_CLAIM.test(s) && !NORWEGIAN_CONTEXT.test(s));
  return [["title", title], ["description", description], ["lead", lead]].filter(([, text]) => attributed(text ?? "")).map(([where]) => where!);
}

function section(content: string, heading: RegExp): string {
  const parts = content.split(/^#{2,3}\s+/m);
  return parts.find((part) => heading.test(part.split("\n")[0] ?? "")) ?? "";
}

const CATEGORY: readonly [RegExp, keyof Omit<GateAssessment, "verifiedSourceEvidence" | "notMachineVerified">][] = [
  [/^(unsupported_|figure_|unverified_sensitive_claim|unverified_named_party|norwegian_attribution_unsupported|undocumented_claim|legal_claim|insufficient_source_evidence|source_not_reachable)/, "unverifiedClaims"],
  [/^(norwegian_context_missing|investment_advice_language|no_existing_topic|search_intent_conflict|not_a_news_article|duplicate_check_not_clean)/, "editorialJudgement"],
  [/./, "structuralValidation"],
];

export function evaluateEditorialGate(input: GateInput): GateResult {
  const reject: string[] = [];
  const review: string[] = [];
  const published = Date.parse(input.sourcePublishedAt);
  const ageHours = (input.now - published) / 3_600_000;

  // Controls the run itself must have passed.
  if (!input.autoPublishSwitch) review.push("auto_publish_switched_off");
  if (!input.attemptReserved) reject.push("attempt_not_reserved");
  if (!input.legacyEligible) review.push("publish_eligibility_failed");

  // Source, rights and freshness.
  if (!input.source) reject.push("source_not_registered");
  else {
    if (!input.source.autoPublish) review.push("source_not_approved_for_auto_publish");
    if (input.source.rights === "link_only" || input.source.rights === "unverified") review.push("rights_do_not_cover_intended_use");
    // Reuse terms are documented for named parts of a publisher's site, never for the whole institution.
    else if (!input.source.licence) review.push("licence_not_documented");
    else if (!inDocumentedScope(input.sourceUrl, input.source)) review.push("source_page_outside_documented_reuse_scope");
  }
  if (!input.sourceReachable) review.push("source_not_reachable");
  if (!Number.isFinite(ageHours) || ageHours < -0.1) reject.push("invalid_source_date");
  else if (ageHours > 72) reject.push("event_not_fresh");
  if ([...input.evidence.trim()].length < 800) review.push("insufficient_source_evidence");

  // Duplicates and search-intent conflicts.
  if (input.semanticDecision === "duplicate") reject.push("duplicate_article");
  else if (!input.semanticAvailable || input.semanticDecision !== "unique") review.push("duplicate_check_not_clean");
  if (input.evergreenTitleConflict) review.push("search_intent_conflict_with_evergreen");
  if (input.articleType !== "news") review.push("not_a_news_article");

  // Metadata, slug and source references.
  if (!SLUG.test(input.slug) || input.slug.length < 8 || input.slug.length > 100) reject.push("invalid_slug");
  if (input.slugTaken) reject.push("slug_already_used");
  if (input.title.length < 10 || input.title.length > 110) review.push("title_length");
  if (input.metaDescription.length < 50 || input.metaDescription.length > 160) review.push("meta_description_length");
  if (!input.archivedSources.includes(input.sourceUrl)) review.push("source_url_not_cited");
  if (input.source && !input.content.toLowerCase().includes(input.source.name.toLowerCase())) {
    review.push("source_not_named_in_text");
  }

  // Editorial substance.
  if (words(section(input.content, /norsk kontekst/i)) < 40) review.push("norwegian_context_missing");
  if (input.knownTopicOrEntityMatches < 1) review.push("no_existing_topic_or_entity_relation");
  if (ADVICE.test(input.content) || ADVICE.test(input.title)) review.push("investment_advice_language");

  // Quantitative claims: unit, size, period, direction and subject must agree with one source passage.
  const article = `${input.title}\n${input.metaDescription}\n${input.content}`;
  const year = Number.isFinite(published) ? [String(new Date(published).getUTCFullYear())] : [];
  const checked = checkFigures(article, input.evidence, input.source?.language ?? "no", year);
  const flag = (code: string, list: string[]) => { if (list.length > 0) review.push(`${code}:${list.slice(0, 5).join("|")}`); };
  flag("unsupported_figures", checked.unsupported);
  flag("figure_unit_or_magnitude_mismatch", checked.unit);
  flag("figure_period_mismatch", checked.period);
  flag("figure_direction_mismatch", checked.direction);
  flag("figure_context_unverified", checked.context);
  const sourceYears = new Set([...(input.evidence.match(/(?<![\d.,])(?:19|20)\d{2}(?![\d%])/g) ?? []), ...year]);
  flag("unsupported_year", [...new Set(plain(article).match(/(?<![\d.,\p{L}-])(?:19|20)\d{2}(?![\d%\p{L}-])/gu) ?? [])].filter((y) => !sourceYears.has(y)));

  // Legal, regulatory and sensitive financial statements: primary source, attribution, and the
  // same statement and parties in the source text. Anything less goes to an editor.
  const sensitive = unverifiedSensitiveClaims(article, input.evidence, input.source?.name ?? "");
  flag("unverified_sensitive_claim", sensitive);
  flag("undocumented_claim", undocumentedClaims(article, input.evidence));
  // Names and Norwegian attribution in the headline, description and lead must be carried by the source.
  const lead = leadOf(input.content);
  flag("unverified_named_party", unverifiedNamedParties(input.title, input.metaDescription, lead, input.evidence, input.source));
  flag("norwegian_attribution_unsupported", unsupportedNorwegianAttribution(input.title, input.metaDescription, lead, input.evidence, input.source));
  if (SENSITIVE.some((kind) => kind.claim.test(plain(article))) &&
      (input.source?.kind !== "primary" || !HEDGED.test(input.content))) {
    review.push("legal_claim_needs_review");
  }

  const assessment: GateAssessment = {
    verifiedSourceEvidence: checked.verified, structuralValidation: [], unverifiedClaims: [], editorialJudgement: [],
    notMachineVerified: "non_numeric_claims",
  };
  for (const reason of [...reject, ...review]) {
    assessment[CATEGORY.find(([pattern]) => pattern.test(reason))![1]].push(reason);
  }
  const decision: GateDecision = reject.length > 0 ? "REJECT" : review.length > 0 ? "REVIEW_REQUIRED" : "PUBLISH";
  return { decision, reject, review, assessment };
}

// V1 editorial publishing gate for automatically generated news. It runs after
// the existing publish-eligibility limits and can only make the outcome
// stricter. The model's own quality score never authorises publication.
import type { SourceEntry } from "./source-registry.ts";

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

export type GateResult = { decision: GateDecision; reject: string[]; review: string[] };

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Figures with a unit or a decimal: "2,8 prosent", "4.5%", "$12 billion", "3,2 mrd." */
export function claimedFigures(text: string): string[] {
  const found = text.match(/\d+(?:[ .,\u00a0]\d+)*(?=\s?(?:%|prosent|prosentpoeng|mrd|milliard|mill|million|billion|kroner|kr\b|nok\b|usd\b|dollar|euro|eur\b|basispunkt))/gi) ?? [];
  return [...new Set(found.map(normaliseFigure))].filter((f) => f !== "");
}

function normaliseFigure(raw: string): string {
  // "1 250,5" / "1,250.5" / "2,8" → canonical digits with "." as the decimal sign.
  const compact = raw.replace(/[\s\u00a0]/g, "");
  const lastSep = Math.max(compact.lastIndexOf(","), compact.lastIndexOf("."));
  if (lastSep === -1) return compact;
  const decimals = compact.length - lastSep - 1;
  const whole = compact.slice(0, lastSep).replace(/[.,]/g, "");
  const tail = compact.slice(lastSep + 1);
  return decimals === 3 ? `${whole}${tail}` : `${whole}.${tail}`.replace(/\.?0+$/, "");
}

function evidenceFigures(evidence: string): Set<string> {
  const all = evidence.match(/\d+(?:[ .,\u00a0]\d+)*/g) ?? [];
  return new Set(all.map(normaliseFigure));
}

const ADVICE = /(kjøpsanbefaling|salgsanbefaling|bør (?:du |man |investorer )?(?:kjøpe|selge)|vi anbefaler|anbefaler (?:å )?(?:kjøp|salg)|garantert avkastning|risikofri|sikker gevinst|kursmål)/i;
const LEGAL = /(tiltal|siktet|siktelse|dømt|\bdom\b|svindel|bedrageri|hvitvasking|innsidehandel|markedsmanipul|overtredelsesgebyr|konkurs|charges|fraud|lawsuit|søksmål|sanksjon)/i;
const HEDGED = /(ifølge|opplyser|skriver|melder|i en pressemelding|uttaler)/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function section(content: string, heading: RegExp): string {
  const parts = content.split(/^#{2,3}\s+/m);
  return parts.find((part) => heading.test(part.split("\n")[0] ?? "")) ?? "";
}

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

  // Every figure in the article must be present in the source text.
  const supported = evidenceFigures(input.evidence);
  const unsupported = claimedFigures(`${input.title} ${input.content}`).filter((f) => !supported.has(f));
  if (unsupported.length > 0) review.push(`unsupported_figures:${unsupported.slice(0, 5).join("|")}`);

  // Legal and enforcement claims need a primary source and attribution in the text.
  if (LEGAL.test(`${input.title} ${input.content}`) &&
      (input.source?.kind !== "primary" || !HEDGED.test(input.content))) {
    review.push("legal_claim_needs_review");
  }

  const decision: GateDecision = reject.length > 0 ? "REJECT" : review.length > 0 ? "REVIEW_REQUIRED" : "PUBLISH";
  return { decision, reject, review };
}

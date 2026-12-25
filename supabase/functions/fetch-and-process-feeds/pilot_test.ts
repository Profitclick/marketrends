import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { parseRSS } from "./rss-parse.ts";
import { attemptBlockers, attemptCostCeiling, BUILD_ID, candidateScopeBlocker, feedInPilotScope, inPilotScope, parsePilotScope, type LedgerState, MODEL_PRICES, PILOT_LIMITS, PILOT_MODELS, PRICE_SHEET, pilotSwitches, pricesValid, worstCaseCredits } from "./pilot-controls.ts";
import { EMBED_MODEL } from "../_shared/semantic.ts";
import { discover, INDIRECT_RELEVANCE, sourceKey } from "./discovery.ts";
import { checkFigures, evaluateEditorialGate, figures, GATE_VERSION, type GateInput, unverifiedSensitiveClaims } from "./editorial-gate.ts";
import { inDocumentedScope, SOURCE_REGISTRY, sourceForUrl } from "./source-registry.ts";
import { evidenceFromHtml } from "./source-evidence.ts";
import { evaluatePublishEligibility } from "./publish-eligibility.ts";

const env = (values: Record<string, string>) => (name: string) => values[name];
const NOW = Date.parse("2026-12-09T22:00:00Z");

// --- parser ---------------------------------------------------------------
Deno.test("parser reads CDATA dates and links (Federal Reserve shape)", () => {
  const xml = `<rss><channel><item><title>Federal Reserve issues FOMC statement</title>
    <link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></link>
    <description><![CDATA[Statement]]></description><pubDate><![CDATA[Wed, 9 Dec 2026 19:00:00 GMT]]></pubDate></item></channel></rss>`;
  const [item] = parseRSS(xml);
  assertEquals(item?.pubDate, "Wed, 9 Dec 2026 19:00:00 GMT");
  assertEquals(item?.link, "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm");
});
Deno.test("parser reads items with attributes and Atom entries", () => {
  const rdf = `<rdf:RDF><item rdf:about="https://example.org/a"><title>A</title><link>https://example.org/a</link><dc:date>2026-12-09T10:00:00Z</dc:date></item></rdf:RDF>`;
  assertEquals(parseRSS(rdf)[0]?.pubDate, "2026-12-09T10:00:00Z");
  const atom = `<feed><entry><title type="text">Nytt rundskriv</title><link href="https://www.finanstilsynet.no/nyhetsarkiv/x/"/><updated>2026-12-09T09:00:00+01:00</updated><summary>Kort</summary></entry></feed>`;
  const [entry] = parseRSS(atom);
  assertEquals(entry?.link, "https://www.finanstilsynet.no/nyhetsarkiv/x/");
  assertEquals(entry?.description, "Kort");
  assertEquals(entry?.pubDate, "2026-12-09T09:00:00+01:00");
});
Deno.test("parser does not confuse <item> with <itemgroup> or drop plain items", () => {
  const xml = `<rss><itemgroup>x</itemgroup><item><title>T</title><link>https://ssb.no/a</link></item></rss>`;
  assertEquals(parseRSS(xml).length, 1);
});

// --- switches -------------------------------------------------------------
Deno.test("all three switches are off by default and only the exact string true turns one on", () => {
  assertEquals(pilotSwitches(env({})), { killed: false, discovery: false, generation: false, autoPublish: false });
  assertEquals(pilotSwitches(env({ EDITORIAL_GENERATION_ENABLED: "TRUE", EDITORIAL_DISCOVERY_ENABLED: "1" })).generation, false);
  assertEquals(pilotSwitches(env({ EDITORIAL_DISCOVERY_ENABLED: "true" })), { killed: false, discovery: true, generation: false, autoPublish: false });
});
Deno.test("auto-publish needs the generation switch too; the kill switch stops everything", () => {
  assertEquals(pilotSwitches(env({ EDITORIAL_AUTOPUBLISH_ENABLED: "true" })).autoPublish, false);
  const all = { EDITORIAL_DISCOVERY_ENABLED: "true", EDITORIAL_GENERATION_ENABLED: "true", EDITORIAL_AUTOPUBLISH_ENABLED: "true" };
  assertEquals(pilotSwitches(env(all)).autoPublish, true);
  assertEquals(pilotSwitches(env({ ...all, EDITORIAL_PILOT_KILL_SWITCH: "yes" })), { killed: true, discovery: false, generation: false, autoPublish: false });
  assertEquals(pilotSwitches(env({ ...all, EDITORIAL_PILOT_KILL_SWITCH: "false" })).generation, true);
});

// --- budget ---------------------------------------------------------------
const ledger = (over: Partial<LedgerState> = {}): LedgerState => ({
  pilotAuthorized: true, pilotExpiresAt: "2026-12-16T00:00:00Z", killedAt: null, budgetCredits: 1, spentCredits: 0,
  attemptsLast24h: 0, attemptsTotal: 0, attemptsThisRun: 0, attemptInFlight: false, candidateAlreadyProcessed: false, ...over,
});
Deno.test("approved limits: 1 published per run and per 24 h, 2 attempts per 24 h, 14 per pilot, 7 days, no retries", () => {
  assertEquals([PILOT_LIMITS.maxPublishedPerRun, PILOT_LIMITS.maxPublishedPer24h, PILOT_LIMITS.maxAttemptsPer24h,
    PILOT_LIMITS.maxAttemptsPerPilot, PILOT_LIMITS.maxPilotDays, PILOT_LIMITS.maxProviderCallsPerAttempt], [1, 1, 2, 14, 7, 1]);
});
Deno.test("an unknown model price blocks generation", () => {
  assertEquals(worstCaseCredits([{ model: "vendor/unlisted", inputTokens: 100, outputTokens: 100 }]), null);
  assertEquals(attemptCostCeiling(8000, NOW, { generation: "vendor/unlisted", embedding: PILOT_MODELS.embedding }), null);
  assertEquals(attemptBlockers(ledger(), null, NOW), ["unknown_cost"]);
});
Deno.test("worst-case attempt cost is known and 14 attempts fit the 2-credit ceiling", () => {
  const cost = attemptCostCeiling(10000, NOW);
  assert(cost !== null && cost > 0);
  assertEquals(cost, 0.036176);
  assert(cost * PILOT_LIMITS.maxAttemptsPerPilot <= PILOT_LIMITS.maxBudgetCredits);
});
Deno.test("budget stops before it is exceeded", () => {
  assertEquals(attemptBlockers(ledger({ spentCredits: 0.9, budgetCredits: 1 }), 0.13, NOW), ["pilot_budget_exhausted"]);
  assertEquals(attemptBlockers(ledger({ spentCredits: 0.87, budgetCredits: 1 }), 0.13, NOW), []);
  assertEquals(attemptBlockers(ledger({ budgetCredits: 5 }), 0.13, NOW), ["budget_not_set"]);
});
Deno.test("attempt limits, concurrency, expiry, kill and replays each block", () => {
  assertEquals(attemptBlockers(ledger({ attemptsThisRun: 1 }), 0.1, NOW), ["run_attempt_limit"]);
  assertEquals(attemptBlockers(ledger({ attemptsLast24h: 2 }), 0.1, NOW), ["daily_attempt_limit"]);
  assertEquals(attemptBlockers(ledger({ attemptsTotal: 14 }), 0.1, NOW), ["pilot_attempt_limit"]);
  assertEquals(attemptBlockers(ledger({ attemptInFlight: true }), 0.1, NOW), ["generation_in_progress"]);
  assertEquals(attemptBlockers(ledger({ pilotExpiresAt: "2026-12-09T21:59:59Z" }), 0.1, NOW), ["pilot_expired"]);
  assertEquals(attemptBlockers(ledger({ killedAt: "2026-12-09T21:00:00Z" }), 0.1, NOW), ["pilot_killed"]);
  assertEquals(attemptBlockers(ledger({ candidateAlreadyProcessed: true }), 0.1, NOW), ["candidate_already_processed"]);
  assertEquals(attemptBlockers(ledger({ pilotAuthorized: false, pilotExpiresAt: null, budgetCredits: null }), 0.1, NOW),
    ["pilot_not_authorized", "pilot_expired", "budget_not_set"]);
});

// --- discovery ------------------------------------------------------------
const item = (title: string, link: string, hoursAgo: number, description = "") =>
  ({ title, link, description, pubDate: new Date(NOW - hoursAgo * 3_600_000).toISOString() });
Deno.test("source key drops tracking, www, fragments and trailing slashes", () => {
  assertEquals(sourceKey("https://www.regjeringen.no/no/aktuelt/x/id1/?utm_source=regjeringen.no&amp;utm_medium=rss#top"), "regjeringen.no/no/aktuelt/x/id1");
  assertEquals(sourceKey("https://ecb.europa.eu//press/a.html?b=1"), "ecb.europa.eu/press/a.html?b=1");
  assertEquals(sourceKey("ftp://x.no/a"), null);
  assertEquals(sourceKey("https://ssb.no/"), null);
});
Deno.test("a fresh, material primary-source item qualifies; unregistered hosts are ignored", () => {
  const out = discover([
    item("Norges Bank holder styringsrenten uendret på 4 prosent", "https://www.norges-bank.no/aktuelt/nyheter/2026/rente/", 2),
    item("Styringsrenten uendret", "https://unknown-blog.example/rente", 1),
  ], { now: NOW });
  assertEquals(out.length, 1);
  assertEquals(out[0]?.qualified, true);
  assertEquals([out[0]?.signals.gscVisibility, out[0]?.signals.marketDemand, out[0]?.signals.external], ["unknown", "unknown", []]);
  assertEquals([out[0]?.signals.relevanceKind, out[0]?.signals.relevanceBasis], ["direct", ["norwegian_source", "norway_named"]]);
});
Deno.test("stale, immaterial, future and non-Norwegian items do not qualify", () => {
  const reasons = (title: string, link: string, hours: number) => discover([item(title, link, hours)], { now: NOW })[0]?.reasons ?? [];
  assert(reasons("SSB: inflasjon steg i november", "https://www.ssb.no/a", 80).includes("stale"));
  assert(reasons("Ny direktør ansatt", "https://www.ssb.no/b", 2).includes("not_material"));
  assert(reasons("SSB: inflasjon steg", "https://www.ssb.no/c", -5).includes("published_in_future"));
  assert(reasons("SEC charges Texas adviser with fraud", "https://www.sec.gov/newsroom/press-releases/x", 2).includes("no_documented_norwegian_relevance"));
  assert(discover([{ title: "KPI opp", link: "https://www.ssb.no/d", description: "", pubDate: "i går" }], { now: NOW })[0]?.reasons.includes("invalid_publication_time"));
});
Deno.test("same URL is taken once; same event keeps only the strongest source", () => {
  const out = discover([
    item("Norges Bank holder styringsrenten uendret på 4 prosent", "https://www.norges-bank.no/r?utm_source=rss", 2),
    item("Norges Bank holder styringsrenten uendret på 4 prosent", "https://norges-bank.no/r/", 2),
    item("Norges Bank holder styringsrenten uendret på 4 prosent i desember", "https://e24.no/rente", 1),
  ], { now: NOW });
  assertEquals(out.length, 2);
  assertEquals(out.filter((c) => c.qualified).map((c) => c.source.id), ["norges-bank"]);
  assert(out.find((c) => c.source.id === "e24")?.reasons.includes("same_event_as_stronger_source"));
  assertEquals(out[0]?.signals.corroboration, 1);
});
Deno.test("processed candidates and already covered events never reach generation", () => {
  const news = item("Finanstilsynet ilegger overtredelsesgebyr til bank", "https://www.finanstilsynet.no/nyhetsarkiv/gebyr/", 3);
  assert(discover([news], { now: NOW, knownSourceKeys: new Set(["finanstilsynet.no/nyhetsarkiv/gebyr"]) })[0]?.reasons.includes("already_processed"));
  assert(discover([news], { now: NOW, knownTitleTokens: [["bank", "finanstilsynet", "ilegger", "overtredelsesgebyr"]] })[0]?.reasons.includes("event_already_covered"));
});
Deno.test("secondary press alone never qualifies", () => {
  const out = discover([item("Bitcoin faller etter rentebeslutning i Norge", "https://e24.no/krypto", 1)], { now: NOW });
  assert(out[0]?.reasons.includes("uncorroborated_secondary_source"));
});
Deno.test("discovery is deterministic", () => {
  const items = [item("SSB: KPI steg 2,8 prosent", "https://www.ssb.no/kpi", 3), item("Fed: FOMC statement on Norway krone swap", "https://www.federalreserve.gov/a", 3)];
  assertEquals(discover(items, { now: NOW }), discover([...items].reverse(), { now: NOW }));
});

// --- editorial gate -------------------------------------------------------
const ssb = sourceForUrl("https://www.ssb.no/x", SOURCE_REGISTRY);
const evidence = "Konsumprisindeksen steg 2,8 prosent fra november 2025 til november 2026. " + "Statistisk sentralbyrå opplyser at prisveksten var bredt basert. ".repeat(15);
const content = `## KPI steg 2,8 prosent\n\n**Ingress:** Ifølge Statistisk sentralbyrå steg konsumprisindeksen 2,8 prosent.\n\n### Bakgrunn\nTallene gjelder november.\n\n### Norsk kontekst\n${"Prisveksten påvirker norske husholdninger og Norges Banks rentevurdering fremover. ".repeat(8)}\n\n### Konsekvenser\nMarkedet følger med.`;
const gate = (over: Partial<GateInput> = {}): GateInput => ({
  source: ssb, sourceUrl: "https://www.ssb.no/x", sourceReachable: true, sourcePublishedAt: new Date(NOW - 3 * 3_600_000).toISOString(),
  evidence, title: "KPI steg 2,8 prosent i november", slug: "kpi-steg-2-8-prosent-i-november", slugTaken: false,
  metaDescription: "Konsumprisindeksen steg 2,8 prosent det siste året, ifølge Statistisk sentralbyrå.", content,
  archivedSources: ["https://www.ssb.no/x"], articleType: "news", knownTopicOrEntityMatches: 2, semanticAvailable: true,
  semanticDecision: "unique", evergreenTitleConflict: false, legacyEligible: true, attemptReserved: true, autoPublishSwitch: true, now: NOW, ...over,
});
Deno.test("a fully evidenced primary-source news article may publish", () => {
  const out = evaluateEditorialGate(gate());
  assertEquals([out.decision, out.reject, out.review], ["PUBLISH", [], []]);
  // The figure is verified against the source passage; statements without figures are not machine-verified.
  assertEquals(out.assessment, { verifiedSourceEvidence: ["2.8 percent"], structuralValidation: [], unverifiedClaims: [], editorialJudgement: [], notMachineVerified: "non_numeric_claims" });
});
Deno.test("figures are compared across Norwegian and English number formats", () => {
  assertEquals(figures("steg 2,8 prosent og 1 250,5 mrd. kroner", "no").map((f) => f.label), ["2.8 percent", "1250500000000 NOK"]);
  assertEquals(figures("rose 2.8 percent to NOK 1,250.5 billion", "en").map((f) => f.label), ["2.8 percent", "1250500000000 NOK"]);
  assertEquals(figures("hevet med 25 basispunkter, altså 0,25 prosentpoeng", "no").map((f) => f.label), ["0.25 pp", "0.25 pp"]);
});
Deno.test("a figure missing from the source sends the article to review", () => {
  const out = evaluateEditorialGate(gate({ content: content.replace("Tallene gjelder november.", "Kjerneinflasjonen var 3,4 prosent.") }));
  assertEquals(out.decision, "REVIEW_REQUIRED");
  assertEquals(out.review, ["unsupported_figures:3.4 percent"]);
  assertEquals(out.assessment.unverifiedClaims, ["unsupported_figures:3.4 percent"]);
});
Deno.test("missing evidence, unreachable source and switch off each mean review, never publish", () => {
  assert(evaluateEditorialGate(gate({ evidence: "For kort. 2,8" })).review.includes("insufficient_source_evidence"));
  assertEquals(evaluateEditorialGate(gate({ sourceReachable: false })).review, ["source_not_reachable"]);
  assertEquals(evaluateEditorialGate(gate({ autoPublishSwitch: false })).decision, "REVIEW_REQUIRED");
  assertEquals(evaluateEditorialGate(gate({ legacyEligible: false })).review, ["publish_eligibility_failed"]);
});
Deno.test("secondary press, missing rights and unregistered sources cannot publish", () => {
  const e24 = sourceForUrl("https://e24.no/a", SOURCE_REGISTRY);
  const out = evaluateEditorialGate(gate({ source: e24, content: content + " E24" }));
  assertEquals(out.decision, "REVIEW_REQUIRED");
  assert(out.review.includes("rights_do_not_cover_intended_use") && out.review.includes("source_not_approved_for_auto_publish"));
  assertEquals(evaluateEditorialGate(gate({ source: null })).reject, ["source_not_registered"]);
});
Deno.test("duplicates, stale events, bad slugs and unreserved attempts are rejected", () => {
  assertEquals(evaluateEditorialGate(gate({ semanticDecision: "duplicate" })).reject, ["duplicate_article"]);
  assertEquals(evaluateEditorialGate(gate({ sourcePublishedAt: new Date(NOW - 80 * 3_600_000).toISOString() })).reject, ["event_not_fresh"]);
  assertEquals(evaluateEditorialGate(gate({ slug: "KPI steg" })).reject, ["invalid_slug"]);
  assertEquals(evaluateEditorialGate(gate({ slugTaken: true })).reject, ["slug_already_used"]);
  assertEquals(evaluateEditorialGate(gate({ attemptReserved: false })).reject, ["attempt_not_reserved"]);
});
Deno.test("unclear duplicate check, intent conflict, advice and missing context mean review", () => {
  assertEquals(evaluateEditorialGate(gate({ semanticAvailable: false, semanticDecision: "unavailable" })).review, ["duplicate_check_not_clean"]);
  assertEquals(evaluateEditorialGate(gate({ semanticDecision: "merge" })).review, ["duplicate_check_not_clean"]);
  assertEquals(evaluateEditorialGate(gate({ evergreenTitleConflict: true })).review, ["search_intent_conflict_with_evergreen"]);
  assertEquals(evaluateEditorialGate(gate({ content: content + "\nVi anbefaler å kjøpe." })).review, ["investment_advice_language"]);
  assertEquals(evaluateEditorialGate(gate({ content: content.replace(/### Norsk kontekst[\s\S]*?### Konsekvenser/, "### Konsekvenser") })).review, ["norwegian_context_missing"]);
  assertEquals(evaluateEditorialGate(gate({ knownTopicOrEntityMatches: 0 })).review, ["no_existing_topic_or_entity_relation"]);
  assertEquals(evaluateEditorialGate(gate({ archivedSources: [] })).review, ["source_url_not_cited"]);
});
Deno.test("legal claims need a primary source and attribution", () => {
  const legal = content + "\nBanken er ilagt overtredelsesgebyr.";
  const withFine = evidence + " Finanstilsynet har ilagt banken et overtredelsesgebyr.";
  assertEquals(evaluateEditorialGate(gate({ content: legal, evidence: withFine })).decision, "PUBLISH");
  assertEquals(evaluateEditorialGate(gate({ content: legal.replace(/Ifølge /g, "").replace(/opplyser/g, ""), evidence: withFine })).review, ["legal_claim_needs_review"]);
  // The same sentence without the statement in the source is an unverified claim.
  assertEquals(evaluateEditorialGate(gate({ content: legal })).review, ["unverified_sensitive_claim:penalty"]);
});

// --- evidence and source approval -------------------------------------------
Deno.test("evidence is the main text of the source page, without scripts or navigation, and capped", () => {
  const html = `<html><body><nav>Meny</nav><main><h1>KPI steg 2,8&nbsp;prosent</h1><script>x()</script><p>Prisveksten &amp; l&oslash;nn.</p></main><footer>Kontakt</footer></body></html>`;
  assertEquals(evidenceFromHtml(html), "KPI steg 2,8 prosent Prisveksten & lønn.");
  assertEquals([...evidenceFromHtml(`<main>${"å".repeat(7000)}</main>`)].length, 6000);
});
Deno.test("the source contract decides auto-publish approval; the legacy name list does not override it", () => {
  const base = { qualityScore: 0.95, scoreSource: "ai", preScore: 0.8, title: "Norges Bank holder renten uendret", metaDescription: "m".repeat(120),
    content: "ord ".repeat(500), tagsLength: 5, sourceEvidenceChars: 2000, semanticAvailable: true, semanticDecision: "unique",
    autoPublishEnabled: true, publishedLast24h: 0, autoPublishedThisRun: 0 };
  assert(!evaluatePublishEligibility({ ...base, sourceName: "CNBC Top News", sourceApprovedForAutoPublish: false }).eligible);
  const approved = evaluatePublishEligibility({ ...base, sourceName: "Norges Bank", sourceApprovedForAutoPublish: true });
  assert(!approved.reasons.includes("source_not_trusted_for_auto_publish"));
});

Deno.test("routine items need a second source, off-topic items never qualify, unverified rights never auto-publish", () => {
  const routine = discover([item("SSB: ny statistikk om eksport av laks", "https://www.ssb.no/laks", 2)], { now: NOW })[0];
  assert(routine?.reasons.includes("routine_item_without_corroboration"));
  const offTopic = discover([item("Høring om ny familievernforskrift", "https://www.regjeringen.no/no/dokumenter/x/id1/", 2)], { now: NOW })[0];
  assert(offTopic?.reasons.includes("outside_editorial_areas"));
  for (const host of ["regjeringen.no", "finanstilsynet.no", "ecb.europa.eu"]) {
    const entry = sourceForUrl(`https://www.${host}/x`, SOURCE_REGISTRY);
    assertEquals([entry?.rights, entry?.autoPublish], ["unverified", false]);
  }
  assertEquals(SOURCE_REGISTRY.filter((s) => s.autoPublish).map((s) => s.id), ["norges-bank", "ssb", "sec", "federal-reserve"]);
  // Approval needs documented terms: page, date read, verbatim wording, exclusions and a path scope.
  for (const s of SOURCE_REGISTRY) {
    assertEquals(s.autoPublish, !!s.licence && (s.evidencePaths ?? []).length > 0, s.id);
    if (s.licence) assert(s.licence.termsUrl.includes(s.host) && s.licence.quote.length > 60 && s.licence.excludes.length > 0 && /^\d{4}-\d\d-\d\d$/.test(s.licence.verifiedOn), s.id);
  }
  assert(SOURCE_REGISTRY.every((s) => !s.autoPublish || (s.kind === "primary" && s.rights !== "link_only" && s.rights !== "unverified")));
});

// --- pre-activation remediation: regression tests ---------------------------
const one = (title: string, link: string, hours = 2, description = "", options = {}) => discover([item(title, link, hours, description)], { now: NOW, ...options })[0];

Deno.test("editorial-area keywords match as whole words (the escaped word boundaries were a bug)", () => {
  // "KPI", "BNP", "GDP" and "AMLA" never matched before, because the pattern contained a literal backslash-b.
  assertEquals(one("SSB: BNP for Fastlands-Norge", "https://www.ssb.no/bnp").signals.topicalRelevance, 1);
  assertEquals(one("AMLA publishes first work programme", "https://www.ecb.europa.eu/amla").signals.topicalRelevance, 1);
  // A keyword inside another word is not a match: "important" is not "import".
  const offTopic = one("An important update on staff parking", "https://www.sec.gov/newsroom/press-releases/parking");
  assertEquals(offTopic.signals.topicalRelevance, 0);
  assert(offTopic.reasons.includes("outside_editorial_areas") && offTopic.reasons.includes("not_material"));
});

Deno.test("an international event qualifies through documented indirect relevance without naming Norway", () => {
  const fed = one("Federal Reserve issues FOMC statement", "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm");
  assertEquals([fed.qualified, fed.signals.relevanceKind, fed.signals.relevanceBasis, fed.signals.norwegianRelevance], [true, "indirect", ["global_monetary_policy"], 0.8]);
  const sec = one("SEC Adopts Final Rule on Bitcoin ETF Disclosures", "https://www.sec.gov/newsroom/press-releases/2026-200");
  assertEquals([sec.qualified, sec.signals.relevanceBasis], [true, ["crypto_market"]]);
  // Indirect relevance scores below direct relevance, and every rule names its channel.
  assert(fed.signals.norwegianRelevance < one("Norges Bank holder styringsrenten uendret", "https://www.norges-bank.no/aktuelt/x").signals.norwegianRelevance);
  assert(INDIRECT_RELEVANCE.every((rule) => rule.channel.length > 20));
});

Deno.test("international items still need materiality, freshness, a registered source and a documented channel", () => {
  assert(one("SEC charges Texas adviser with fraud", "https://www.sec.gov/newsroom/press-releases/x").reasons.includes("no_documented_norwegian_relevance"));
  assert(one("Federal Reserve Board announces new parking policy", "https://www.federalreserve.gov/newsevents/pressreleases/p.htm").reasons.includes("not_material"));
  assert(one("Federal Reserve issues FOMC statement", "https://www.federalreserve.gov/newsevents/pressreleases/m.htm", 90).reasons.includes("stale"));
  // A publisher's own name in its own headline is not evidence of relevance.
  const own = one("SEC Charges Whiskey Company for Fraudulent Scheme", "https://www.sec.gov/newsroom/press-releases/w", 2, "", { graphTerms: ["SEC", "Federal Reserve"] });
  assertEquals([own.signals.graphMatches, own.signals.relevanceKind], [[], "none"]);
  // Brand names match by case: "wise" and "meta" as ordinary words are not companies.
  assertEquals(one("A wise move on meta data rules, SEC proposes", "https://www.sec.gov/newsroom/press-releases/m").signals.relevanceKind, "none");
});

Deno.test("international press finds the event and corroborates it, but facts need a primary source", () => {
  const out = discover([
    item("Fed Raises Interest Rates, Signals More Hikes on the Way", "https://www.bloomberg.com/news/articles/fed-raises", 1),
    item("Fed Raises Interest Rates by 25 Basis Points as Bitcoin Trades Higher", "https://decrypt.co/1/fed-raises", 2),
    item("OpenAI launches new model for enterprises", "https://techcrunch.com/2026/12/09/openai-model/", 1),
  ], { now: NOW, graphTerms: ["OpenAI", "Bitcoin"] });
  const bloomberg = out.find((c) => c.source.id === "bloomberg")!;
  assertEquals([bloomberg.qualified, bloomberg.evidence, bloomberg.signals.corroboration, bloomberg.source.autoPublish], [true, "needs_primary_source", 1, false]);
  // The second report of the same event is folded into the first; a lone press item never qualifies.
  assert(out.find((c) => c.source.id === "decrypt")!.reasons.includes("same_event_as_stronger_source"));
  const lone = out.find((c) => c.source.id === "techcrunch")!;
  assert(lone.reasons.includes("uncorroborated_secondary_source"));
  assertEquals([lone.signals.graphMatches, lone.signals.relevanceBasis], [["OpenAI"], ["technology_adoption", "existing_coverage"]]);
});

Deno.test("outside signals are carried but never scored, and demand is never invented", () => {
  const news = item("Norges Bank holder styringsrenten uendret på 4 prosent", "https://www.norges-bank.no/aktuelt/r/", 2);
  const plain = discover([news], { now: NOW })[0]!;
  const signal = { kind: "external_popularity" as const, source: "hacker_news", value: 412, unit: "points", measuredAt: "2026-12-09T21:00:00Z" };
  const rich = discover([news], { now: NOW, external: () => [signal], gscVisibility: () => ({ clicks: 3, impressions: 90, measuredOn: "2026-12-07" }) })[0]!;
  assertEquals(rich.score, plain.score);
  assertEquals([rich.signals.external, rich.signals.gscVisibility, rich.signals.marketDemand], [[signal], "observed", "unknown"]);
  assert(!("topicalAuthority" in plain.signals) && !("demand" in plain.signals));
});

Deno.test("content routing: only news enters the pilot", () => {
  assertEquals(one("Hva er styringsrenten? Norges Bank forklarer", "https://www.norges-bank.no/aktuelt/hva").route, "academy");
  assertEquals(one("SSB: ny rapport om boligpriser", "https://www.ssb.no/rapport").route, "market_intelligence");
  assertEquals(one("Norges Bank holder styringsrenten uendret", "https://www.norges-bank.no/aktuelt/n").route, "news");
  assertEquals(one("Norges Bank holder styringsrenten uendret", "https://www.norges-bank.no/aktuelt/n", 200).route, "evergreen");
  assertEquals(one("Norges Bank holder styringsrenten uendret", "https://www.norges-bank.no/aktuelt/n", 2, "", { knownTitleTokens: [["bank", "holder", "norges", "styringsrenten", "uendret"]] }).route, "update");
});

// A number that also appears in the source is not a verified fact. Each case below passed the
// previous gate, which compared digits only.
const rate = "Komiteen hevet styringsrenten med 0,25 prosentpoeng til 4,5 prosent i desember 2026. Arbeidsledigheten steg til 2,1 prosent i november. Banken hadde et overskudd på 1,2 millioner kroner i tredje kvartal. " + "Norges Bank opplyser at vedtaket var enstemmig. ".repeat(18);
const rateContent = (claim: string) => `## Renten opp\n\n**Ingress:** Ifølge Norges Bank ble renten hevet. ${claim}\n\n### Bakgrunn\nNorges Bank begrunner beslutningen.\n\n### Norsk kontekst\n${"Rentenivået påvirker norske husholdninger med boliglån og bedrifter med gjeld. ".repeat(8)}\n\n### Konsekvenser\nMarkedet følger med.`;
const rateGate = (claim: string, over: Partial<GateInput> = {}) => evaluateEditorialGate(gate({
  source: sourceForUrl("https://www.norges-bank.no/aktuelt/nyheter/Pressemeldinger/2026/x", SOURCE_REGISTRY), sourceUrl: "https://www.norges-bank.no/aktuelt/nyheter/Pressemeldinger/2026/x", archivedSources: ["https://www.norges-bank.no/aktuelt/nyheter/Pressemeldinger/2026/x"],
  evidence: rate, title: "Norges Bank hevet styringsrenten", metaDescription: "Norges Bank hevet styringsrenten, ifølge bankens egen pressemelding om rentemøtet.", content: rateContent(claim), ...over,
}));
Deno.test("a correct claim is verified on unit, size, period, direction and subject together", () => {
  const out = rateGate("Styringsrenten ble hevet med 0,25 prosentpoeng til 4,5 prosent i desember.");
  assertEquals([out.decision, out.assessment.verifiedSourceEvidence], ["PUBLISH", ["0.25 pp", "4.5 percent"]]);
  assertEquals(rateGate("Styringsrenten ble hevet med 25 basispunkter.").decision, "PUBLISH");
});
Deno.test("wrong unit: percentage points reported as per cent", () => {
  assertEquals(rateGate("Styringsrenten ble hevet med 0,25 prosent.").review, ["figure_unit_or_magnitude_mismatch:0.25 percent"]);
});
Deno.test("wrong order of magnitude: millions reported as billions", () => {
  assertEquals(rateGate("Banken hadde et overskudd på 1,2 milliarder kroner i tredje kvartal.").review, ["figure_unit_or_magnitude_mismatch:1200000000 NOK"]);
  // English "billion" is a Norwegian "milliard"; a Norwegian "billion" is a thousand times more.
  assertEquals(checkFigures("Selskapet hentet 3 billioner dollar.", "The company raised $3 billion in new funding.", "en").unit, ["3000000000000 USD"]);
  assertEquals(checkFigures("Selskapet hentet 3 milliarder dollar i ny finansiering.", "The company raised $3 billion in new funding.", "en").verified, ["3000000000 USD"]);
  // Wrong currency: the same number in dollars is not that number in kroner.
  assertEquals(checkFigures("Boten var på 40 millioner kroner.", "The SEC imposed a penalty of $40 million.", "en").unit, ["40000000 NOK"]);
});
Deno.test("wrong period", () => {
  assertEquals(rateGate("Styringsrenten ble hevet til 4,5 prosent i oktober.").review, ["figure_period_mismatch:4.5 percent"]);
  assertEquals(rateGate("Banken hadde et overskudd på 1,2 millioner kroner i første kvartal.").review, ["figure_period_mismatch:1200000 NOK"]);
});
Deno.test("wrong direction", () => {
  assertEquals(rateGate("Styringsrenten ble senket til 4,5 prosent.").review, ["figure_direction_mismatch:4.5 percent"]);
  assertEquals(rateGate("Arbeidsledigheten falt til 2,1 prosent.").review, ["figure_direction_mismatch:2.1 percent"]);
});
Deno.test("wrong context: the right number attached to another subject", () => {
  assertEquals(rateGate("Kjerneinflasjonen steg til 2,1 prosent i november.").review, ["figure_context_unverified:2.1 percent"]);
});
Deno.test("plain counts and years are claims too", () => {
  assertEquals(rateGate("Banken har 3 700 ansatte.").review, ["unsupported_figures:3700 count"]);
  assertEquals(rateGate("Neste rentemøte er varslet til 2028.").review, ["unsupported_year:2028"]);
});
Deno.test("legal, regulatory and sensitive financial statements need the same statement and parties in the source", () => {
  // DNB is also a party the source never names.
  assertEquals(rateGate("DNB er ilagt et overtredelsesgebyr.").review, ["unverified_sensitive_claim:penalty", "unverified_named_party:DNB"]);
  assertEquals(rateGate("Banken er begjært konkurs.").review, ["unverified_sensitive_claim:insolvency"]);
  assertEquals(rateGate("Reglene trer i kraft neste år.").review, ["unverified_sensitive_claim:in_force"]);
  // The statement is in the source, but about another party.
  const source = "Finanstilsynet har ilagt Sparebanken Øst et overtredelsesgebyr for brudd på hvitvaskingsloven.";
  assertEquals(unverifiedSensitiveClaims("Tilsynet har ilagt Sparebanken Øst et overtredelsesgebyr.", source, "Finanstilsynet"), []);
  assertEquals(unverifiedSensitiveClaims("Tilsynet har ilagt DNB et overtredelsesgebyr.", source, "Finanstilsynet"), ["penalty:DNB"]);
  // An English primary source supports the Norwegian statement about the same party.
  assertEquals(unverifiedSensitiveClaims("SEC har tiltalt Acme Capital for bedrageri.", "The SEC today charged Acme Capital with fraud.", "SEC"), []);
  assertEquals(unverifiedSensitiveClaims("SEC har tiltalt Beta Fund for bedrageri.", "The SEC today charged Acme Capital with fraud.", "SEC"), ["charges:Beta|Fund", "fraud:Beta|Fund"]);
});
Deno.test("the assessment keeps evidence, structure, unverified claims and editorial judgement apart", () => {
  const out = rateGate("Styringsrenten ble hevet med 0,25 prosentpoeng. Arbeidsledigheten falt til 2,1 prosent. Vi anbefaler å kjøpe.", { title: "Kort" });
  assertEquals(out.decision, "REVIEW_REQUIRED");
  assertEquals(out.assessment, {
    verifiedSourceEvidence: ["0.25 pp"], structuralValidation: ["title_length"],
    unverifiedClaims: ["figure_direction_mismatch:2.1 percent"], editorialJudgement: ["investment_advice_language"],
    notMachineVerified: "non_numeric_claims",
  });
});

Deno.test("reuse terms cover named parts of a site, never the whole institution", () => {
  const nb = sourceForUrl("https://www.norges-bank.no/aktuelt/x", SOURCE_REGISTRY)!;
  assert(inDocumentedScope("https://www.norges-bank.no/aktuelt/nyheter/Pressemeldinger/2026/2026-12-17-rente/", nb));
  assert(!inDocumentedScope("https://www.norges-bank.no/aktuelt/nyheter/Foredrag-og-taler/2026/x/", nb));
  assert(!inDocumentedScope("https://www.norges-bank.no/tema/Sedler-og-mynter/", nb));
  const outside = rateGate("Styringsrenten ble hevet med 0,25 prosentpoeng.", { sourceUrl: "https://www.norges-bank.no/tema/Sedler-og-mynter/x", archivedSources: ["https://www.norges-bank.no/tema/Sedler-og-mynter/x"] });
  assertEquals(outside.review, ["source_page_outside_documented_reuse_scope"]);
  // Norges Bank permits copying with credit but not altered copies; images and third-party material are excluded everywhere.
  assertEquals(nb.licence?.adaptation, false);
  assert(SOURCE_REGISTRY.filter((s) => s.licence).every((s) => s.licence!.excludes.some((e) => /bilde|photo|logo|artwork/i.test(e))));
  assertEquals(evaluateEditorialGate(gate({ source: { ...ssb!, licence: undefined } })).review, ["licence_not_documented"]);
});

Deno.test("prices have a documented origin and an expiry; an expired price sheet blocks generation", () => {
  assert(PRICE_SHEET.origin.includes("/v1/models") && pricesValid(NOW));
  assertEquals(attemptCostCeiling(10000, Date.parse("2027-01-08T00:00:00Z")), null);
  assertEquals(attemptCostCeiling(10000, Date.parse("2026-12-08T23:59:59Z")), null);
  assertEquals(attemptBlockers(ledger(), attemptCostCeiling(10000, Date.parse("2027-02-01T00:00:00Z")), NOW), ["unknown_cost"]);
});
Deno.test("the budget covers every provider call an attempt makes, with the models actually called", () => {
  assertEquals(Object.keys(PILOT_MODELS).sort(), ["embedding", "generation"]);
  assertEquals(PILOT_MODELS.embedding, EMBED_MODEL);
  assert(Object.values(PILOT_MODELS).every((model) => model in MODEL_PRICES));
});

// --- successor pilot: persistent source allowlist, cap and profile ---------
const NB_FEED = "52e8ce29-2dfa-4225-b56f-ac2d237bc839";
const OTHER_FEED = "063a4054-e1cc-4461-8b1a-7fc20b873637";
const nbScope = { pilot_id: "x", allowed_feed_id: NB_FEED, active: true, source_prefixes: ["norges-bank.no/aktuelt/nyheter/pressemeldinger/"], max_published_per_24h: 1, content_profile: "short_news" };
Deno.test("a pilot scope that is missing, malformed or over the cap allows nothing", () => {
  for (const raw of [null, undefined, "x", {}, { ...nbScope, source_prefixes: [] }, { ...nbScope, source_prefixes: ["norges-bank.no"] },
    { ...nbScope, source_prefixes: ["*"] }, { ...nbScope, max_published_per_24h: 2 }, { ...nbScope, max_published_per_24h: 0 },
    { ...nbScope, content_profile: "long" }, { ...nbScope, active: "true" }]) {
    assertEquals(parsePilotScope(raw), null);
  }
  assertEquals(parsePilotScope(nbScope), { active: true, mode: "legacy_single_feed", allowedFeedId: NB_FEED, feeds: { [NB_FEED]: nbScope.source_prefixes }, sourcePrefixes: nbScope.source_prefixes, maxPublishedPer24h: 1, contentProfile: "short_news" });
});
Deno.test("a Norges Bank pilot reads only Norges Bank press releases: SSB and other paths stay outside", () => {
  const scope = parsePilotScope(nbScope)!;
  const inside = (url: string) => inPilotScope(sourceKey(url), scope);
  assert(inside("https://www.norges-bank.no/aktuelt/nyheter/Pressemeldinger/2026/2026-12-17-rente/"));
  assert(!inside("https://www.norges-bank.no/aktuelt/nyheter/Foredrag-og-taler/2026/x/"));
  assert(!inside("https://www.ssb.no/priser-og-prisindekser/konsumpriser/artikler/x"));
  assert(!inside("https://evilnorges-bank.no/aktuelt/nyheter/Pressemeldinger/x"));
  assert(!inside("https://norges-bank.no.example.com/aktuelt/nyheter/Pressemeldinger/x"));
  assert(!inPilotScope(null, scope));
  assertEquals(["norges-bank.no", "ssb.no", "federalreserve.gov", null].map((h) => feedInPilotScope(NB_FEED, h, scope)), [true, false, false, false]);
});
Deno.test("Norges Bank is used for own reporting with credit and link, never as an adapted copy or with its images", () => {
  const nb = SOURCE_REGISTRY.find((s) => s.id === "norges-bank")!;
  assertEquals([nb.rights, nb.licence?.adaptation, nb.licence?.creditLicence, nb.evidencePaths], ["reuse_with_source", false, undefined, ["/aktuelt/nyheter/pressemeldinger/"]]);
  assert(/Egen journalistisk omtale/.test(nb.licence?.use ?? "") && /bilder/.test(nb.licence?.use ?? ""));
});

// --- exact feed authorisation ---------------------------------------------
const NB_PAGE = "norges-bank.no/aktuelt/nyheter/pressemeldinger/2026/2026-12-17-rente";
Deno.test("the authorised feed id with an authorised path qualifies", () => {
  const scope = parsePilotScope(nbScope)!;
  assert(feedInPilotScope(NB_FEED, "norges-bank.no", scope));
  assertEquals(candidateScopeBlocker(NB_FEED, NB_PAGE, scope), null);
});
Deno.test("another feed on the same domain is rejected: a host match alone authorises nothing", () => {
  const scope = parsePilotScope(nbScope)!;
  assert(!feedInPilotScope(OTHER_FEED, "norges-bank.no", scope));
  assertEquals(candidateScopeBlocker(OTHER_FEED, NB_PAGE, scope), "feed_not_allowed");
  assert(!feedInPilotScope(NB_FEED.toUpperCase(), "norges-bank.no", scope));
});
Deno.test("the authorised feed id with an unauthorised path is rejected", () => {
  const scope = parsePilotScope(nbScope)!;
  assertEquals(candidateScopeBlocker(NB_FEED, "norges-bank.no/aktuelt/nyheter/foredrag-og-taler/2026/x", scope), "source_not_allowed");
  assertEquals(candidateScopeBlocker(NB_FEED, "ssb.no/priser/x", scope), "source_not_allowed");
  assertEquals(candidateScopeBlocker(NB_FEED, null, scope), "source_not_allowed");
});
Deno.test("a missing feed identity is rejected, on the candidate and on the pilot", () => {
  const scope = parsePilotScope(nbScope)!;
  for (const missing of [null, undefined, ""]) {
    assertEquals(candidateScopeBlocker(missing, NB_PAGE, scope), "feed_identity_missing");
    assert(!feedInPilotScope(missing, "norges-bank.no", scope));
  }
  assertEquals(candidateScopeBlocker(NB_FEED, NB_PAGE, null), "feed_authorization_missing");
  const { allowed_feed_id: _none, ...withoutFeed } = nbScope;
  for (const raw of [withoutFeed, { ...nbScope, allowed_feed_id: null }, { ...nbScope, allowed_feed_id: "norges-bank.no" }, { ...nbScope, allowed_feed_id: "" }]) {
    assertEquals(parsePilotScope(raw), null);
  }
});
Deno.test("an expired or killed pilot is rejected whatever feed it names", () => {
  const expired = parsePilotScope({ ...nbScope, active: false })!;
  assertEquals(expired.active, false); // index.ts answers pilot_not_active before any fetch
  assert(attemptBlockers(ledger({ pilotExpiresAt: "2026-12-09T21:59:59Z" }), 0.03, NOW).includes("pilot_expired"));
  assert(attemptBlockers(ledger({ killedAt: "2026-12-09T20:00:00Z" }), 0.03, NOW).includes("pilot_killed"));
});
Deno.test("the deployed copy names its build and its gate revision", () => {
  assertEquals([BUILD_ID, GATE_VERSION], ["run-diagnostics-2026-12-25", "gate-2026-12-19-named-party-attribution"]);
});
Deno.test("fetch-only ingestion asks for no generation and needs no pilot or feed authorisation", async () => {
  const { ingestionMode } = await import("./mode.ts");
  const mode = ingestionMode(JSON.parse('{"fetch_only":true}'));
  assertEquals(mode, { dryRun: false, fetchOnly: true, autoPublish: false });
  const src = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(src.includes("const generationRequested = !dryRun && !fetchOnly && !registryOnly;"));
  // every reservation and every provider call sits after the fetch-only return
  const exit = src.indexOf("if (dryRun || fetchOnly) {");
  assert(exit > 0);
  for (const call of ["reserve_editorial_pilot_attempt", "publish_editorial_pilot_article", "await processArticleWithAI("]) {
    const at = src.indexOf(call);
    assert(at > exit, call);
  }
});

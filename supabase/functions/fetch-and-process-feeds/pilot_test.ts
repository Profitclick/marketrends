import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { parseRSS } from "./rss-parse.ts";
import { attemptBlockers, attemptCostCeiling, type LedgerState, PILOT_LIMITS, pilotSwitches, worstCaseCredits } from "./pilot-controls.ts";
import { discover, sourceKey } from "./discovery.ts";
import { claimedFigures, evaluateEditorialGate, type GateInput } from "./editorial-gate.ts";
import { SOURCE_REGISTRY, sourceForUrl } from "./source-registry.ts";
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
Deno.test("approved limits: 1 per run, 2 per 24 h, 14 per pilot, 7 days, no retries", () => {
  assertEquals([PILOT_LIMITS.maxPublishedPerRun, PILOT_LIMITS.maxPublishedPer24h, PILOT_LIMITS.maxAttemptsPer24h,
    PILOT_LIMITS.maxAttemptsPerPilot, PILOT_LIMITS.maxPilotDays, PILOT_LIMITS.maxProviderCallsPerAttempt], [1, 2, 2, 14, 7, 1]);
});
Deno.test("an unknown model price blocks generation", () => {
  assertEquals(worstCaseCredits([{ model: "vendor/unlisted", inputTokens: 100, outputTokens: 100 }]), null);
  assertEquals(attemptCostCeiling(8000, { generation: "vendor/unlisted", enrichment: "google/gemini-3-flash-preview", embedding: "google/gemini-embedding-2" }), null);
  assertEquals(attemptBlockers(ledger(), null, NOW), ["unknown_cost"]);
});
Deno.test("worst-case attempt cost is known and 14 attempts fit the 2-credit ceiling", () => {
  const cost = attemptCostCeiling(10000);
  assert(cost !== null && cost > 0);
  assertEquals(cost, 0.113027);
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
  assertEquals(out[0]?.signals.demand, "unknown");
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
  assertEquals(evaluateEditorialGate(gate()), { decision: "PUBLISH", reject: [], review: [] });
});
Deno.test("figures are compared across Norwegian and English number formats", () => {
  assertEquals(claimedFigures("steg 2,8 prosent og 1 250,5 mrd. kroner, samt $1,250.5 billion"), ["2.8", "1250.5"]);
});
Deno.test("a figure missing from the source sends the article to review", () => {
  const out = evaluateEditorialGate(gate({ content: content.replace("Tallene gjelder november.", "Kjerneinflasjonen var 3,4 prosent.") }));
  assertEquals(out.decision, "REVIEW_REQUIRED");
  assertEquals(out.review, ["unsupported_figures:3.4"]);
});
Deno.test("missing evidence, unreachable source and switch off each mean review, never publish", () => {
  assertEquals(evaluateEditorialGate(gate({ evidence: "For kort. 2,8" })).review, ["insufficient_source_evidence"]);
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
  assertEquals(evaluateEditorialGate(gate({ content: legal })).decision, "PUBLISH");
  assertEquals(evaluateEditorialGate(gate({ content: legal.replace(/Ifølge /g, "").replace(/opplyser/g, "") })).review, ["legal_claim_needs_review"]);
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
  assert(SOURCE_REGISTRY.every((s) => !s.autoPublish || (s.kind === "primary" && s.rights !== "link_only" && s.rights !== "unverified")));
});

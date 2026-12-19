// Gate D regression: the Gate C pilot draft and the SSB page it was written from (testdata/).
// Correct amounts must verify; manipulated amounts, direction, currency, period and
// statements the source does not carry must not.
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { checkFigures, evaluateEditorialGate, type GateInput, undocumentedClaims } from "./editorial-gate.ts";
import { nextRegisteredCandidate } from "./candidate-evidence.ts";
import { withSourceAttribution } from "./source-attribution.ts";
import { SOURCE_REGISTRY, sourceForUrl } from "./source-registry.ts";
import { attemptCostCeiling, PILOT_LIMITS } from "./pilot-controls.ts";

const load = (name: string) => JSON.parse(Deno.readTextFileSync(new URL(`./testdata/${name}`, import.meta.url)));
const pilot = load("gate-c-ssb.json");            // the draft as generated, plus the source text
const corrected = load("gate-c-ssb-corrected.json");
const text = (content: string, d = corrected) => `${d.title}\n${d.metaDescription}\n${content}`;
const change = (from: string, to: string) => {
  assert(corrected.content.includes(from), `fixture no longer contains: ${from}`);
  return checkFigures(text(corrected.content.replace(from, to)), pilot.evidence, "no", ["2026"]);
};
const clean = { unsupported: [], unit: [], period: [], direction: [], context: [] };

Deno.test("Gate D: the pilot draft's 44 and 15 billion kroner now verify against the SSB text", () => {
  const { verified, ...rest } = checkFigures(text(pilot.content, pilot), pilot.evidence, "no", ["2026"]);
  assertEquals(rest, clean);
  for (const label of ["44000000000 NOK", "15000000000 NOK", "208000000000 NOK", "2.8 percent", "3.4 percent"]) assert(verified.includes(label), label);
});
Deno.test("Gate D: the pilot draft is flagged for analyst view, trend and drawn-down savings", () => {
  assertEquals(undocumentedClaims(text(pilot.content, pilot), pilot.evidence).sort(), ["analyst_view", "savings_drawdown", "trend"]);
});
Deno.test("Gate D: a changed amount is unsupported", () => {
  assertEquals(change("om lag 44 milliarder kroner", "om lag 54 milliarder kroner").unsupported, ["54000000000 NOK"]);
});
Deno.test("Gate D: swapping the change and the final level cannot verify either amount", () => {
  const out = change("økte om lag 15 milliarder kroner i 3. kvartal, til om lag 208 milliarder kroner",
    "økte om lag 208 milliarder kroner i 3. kvartal, til om lag 15 milliarder kroner");
  assertEquals(out.context.sort(), ["15000000000 NOK", "208000000000 NOK"]);
  assert(!out.verified.includes("15000000000 NOK"));
  assert(!out.verified.includes("208000000000 NOK"));
});
Deno.test("Gate D: wrong order of magnitude and wrong currency are unit mismatches", () => {
  assertEquals(change("om lag 44 milliarder kroner", "om lag 44 millioner kroner").unit, ["44000000 NOK"]);
  assertEquals(change("om lag 44 milliarder kroner", "om lag 44 milliarder dollar").unit, ["44000000000 USD"]);
  assertEquals(change("til om lag 208 milliarder kroner", "til om lag 208 milliarder euro").unit, ["208000000000 EUR"]);
});
Deno.test("Gate D: wrong direction is caught for both amounts", () => {
  assertEquals(change("økte med om lag 44 milliarder", "falt med om lag 44 milliarder").direction, ["44000000000 NOK"]);
  assert(change("økte om lag 15 milliarder kroner", "falt om lag 15 milliarder kroner").direction.includes("15000000000 NOK"));
});
Deno.test("Gate D: wrong quarter or year is a period mismatch", () => {
  assertEquals(change("falt med 1,6 prosent i 3. kvartal", "falt med 1,6 prosent i 2. kvartal").period, ["1.6 percent"]);
  assertEquals(change("falt med 1,6 prosent i 3. kvartal", "falt med 1,6 prosent i 3. kvartal 2025").period, ["1.6 percent"]);
});
Deno.test("Gate D: statements the source does not carry are flagged, including an invented cause", () => {
  const add = (s: string) => undocumentedClaims(text(corrected.content.replace("### Konsekvenser", `${s}\n\n### Konsekvenser`)), pilot.evidence).sort();
  assertEquals(add("Analytikere venter at trenden fortsetter, og husholdningene tærer på oppsparte midler."), ["analyst_view", "savings_drawdown", "trend"]);
  assertEquals(add("Rentenivået falt på grunn av svakere kronekurs."), ["cause"]);
});

const source = sourceForUrl(pilot.sourceUrl);
const gateInput = (content: string, over: Partial<GateInput> = {}): GateInput => ({
  source, sourceUrl: pilot.sourceUrl, sourceReachable: true, sourcePublishedAt: pilot.sourcePublishedAt,
  evidence: pilot.evidence, title: corrected.title, slug: corrected.slug, slugTaken: false,
  metaDescription: corrected.metaDescription, content, archivedSources: [pilot.sourceUrl], articleType: "news",
  knownTopicOrEntityMatches: 1, semanticAvailable: true, semanticDecision: "unique", evergreenTitleConflict: false,
  legacyEligible: true, attemptReserved: true, autoPublishSwitch: true,
  now: Date.parse(pilot.sourcePublishedAt) + 12 * 3_600_000, ...over,
});
Deno.test("Gate D: the corrected draft keeps its id and slug, stays unpublished and passes every machine check", () => {
  assertEquals([corrected.id, corrected.slug, corrected.published], ["4208559f-a59d-4c4d-836a-71a7fb8b7f4c", "hoye-energipriser-lofter-bni-husholdningenes-sparerate-faller", false]);
  assert(source);
  const out = evaluateEditorialGate(gateInput(withSourceAttribution(corrected.content, source.name, pilot.sourceUrl)));
  assertEquals([out.reject, out.review], [[], []]);
  assertEquals(out.assessment.unverifiedClaims, []);
  // With the switch off, which is how the corrected draft would be handled, it can only go to review.
  assertEquals(evaluateEditorialGate(gateInput(corrected.content, { autoPublishSwitch: false })).decision, "REVIEW_REQUIRED");
});
Deno.test("Gate D: the pilot draft as generated goes to review even with every switch on", () => {
  const out = evaluateEditorialGate(gateInput(pilot.content, { title: pilot.title, metaDescription: pilot.metaDescription }));
  assertEquals(out.decision, "REVIEW_REQUIRED");
  assert(out.review.some((r) => r.startsWith("undocumented_claim:")));
});
Deno.test("Gate D: the source credit is written by code and replaces any credit the model wrote", () => {
  const out = withSourceAttribution("Tekst.\n\n**Kilde:** en annen side (https://example.com)\nKilder: x", "Statistisk sentralbyrå", pilot.sourceUrl);
  assertEquals(out, `Tekst.\n\nKilde: Statistisk sentralbyrå (${pilot.sourceUrl})`);
});
Deno.test("Gate H: SSB credit carries the CC BY 4.0 link and the adaptation notice, once, and passes the gate", () => {
  assert(source?.licence?.creditLicence);
  const once = withSourceAttribution(corrected.content, source.name, pilot.sourceUrl, source.licence.creditLicence);
  const line = `Kilde: Statistisk sentralbyrå (${pilot.sourceUrl}). Lisens: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/deed.no). Bearbeidet og redaksjonelt oppsummert av Marketrends.no.`;
  assert(once.endsWith(`\n\n${line}`));
  const twice = withSourceAttribution(once, source.name, pilot.sourceUrl, source.licence.creditLicence);
  assertEquals(twice, once);
  assertEquals(twice.split("Kilde:").length - 1, 1);
  // The licence number and the URLs are not figures: same verified set, nothing unsupported.
  const plain = checkFigures(text(corrected.content), pilot.evidence, "no", ["2026"]);
  assertEquals(checkFigures(text(once), pilot.evidence, "no", ["2026"]), plain);
  const out = evaluateEditorialGate(gateInput(once));
  assertEquals([out.reject, out.review, out.assessment.unverifiedClaims], [[], [], []]);
  // Fact checking is not weakened by the credit line.
  const bad = evaluateEditorialGate(gateInput(once.replace("om lag 44 milliarder kroner", "om lag 54 milliarder kroner")));
  assert(bad.decision !== "PUBLISH");
});
Deno.test("Gate H: only SSB is credited as CC BY; every other source keeps the plain credit", () => {
  assertEquals(SOURCE_REGISTRY.filter((s) => s.licence?.creditLicence).map((s) => s.id), ["ssb"]);
  for (const s of SOURCE_REGISTRY.filter((x) => x.id !== "ssb")) {
    const url = `https://${s.host}/a`;
    const out = withSourceAttribution("Tekst.", s.name, url, sourceForUrl(url)?.licence?.creditLicence);
    assertEquals(out, `Tekst.\n\nKilde: ${s.name} (${url})`, s.id);
  }
});
Deno.test("Gate D: a scheduled run takes the strongest registered, qualified, unclaimed candidate or nothing", () => {
  const id = (c: string) => c.repeat(64);
  const rows = [
    { id: id("a"), reason_code: "qualified", claimed_at: "2026-12-10T02:40:00Z" },
    { id: id("b"), reason_code: "insufficient_evidence", claimed_at: null },
    null,
    { id: id("c"), reason_code: "qualified", claimed_at: null },
  ];
  assertEquals(nextRegisteredCandidate(["A", "B", "X", "C"], rows), { entry: "C", candidateId: id("c") });
  assertEquals(nextRegisteredCandidate(["A", "B", "X"], rows.slice(0, 3)), null);
  assertEquals(nextRegisteredCandidate(["A"], rows), null); // rows and entries out of step: nothing is chosen
});
Deno.test("Gate D: fourteen worst-case attempts fit the 0.55 credit budget", () => {
  // 12000 is PROMPT_CHARS_CEILING in index.ts.
  const ceiling = attemptCostCeiling(12000, Date.parse("2026-12-11T12:00:00Z"));
  assert(ceiling !== null && ceiling * PILOT_LIMITS.maxAttemptsPerPilot <= 0.55, String(ceiling));
});

// Gate J: names and Norwegian attribution in the headline, description and lead (testdata/jurisdiction-cases.json).
import { leadOf, unsupportedNorwegianAttribution, unverifiedNamedParties } from "./editorial-gate.ts";
const jurisdiction = load("jurisdiction-cases.json").cases as { slug: string; sourceUrl: string; title: string; metaDescription: string; lead: string; evidence: string }[];
const caseOf = (part: string) => {
  const c = jurisdiction.find((x) => x.slug.includes(part));
  assert(c, part);
  const src = sourceForUrl(c.sourceUrl);
  return { names: unverifiedNamedParties(c.title, c.metaDescription, c.lead, c.evidence, src), norway: unsupportedNorwegianAttribution(c.title, c.metaDescription, c.lead, c.evidence, src) };
};
Deno.test("Gate J: the invented name Henrik Løkke is not in the source and Norway is not its subject", () => {
  const out = caseOf("henrik-lokke");
  assert(out.names.includes("Løkke"), out.names.join());
  assert(out.norway.includes("title") && out.norway.includes("lead"), out.norway.join());
});
Deno.test("Gate J: KAST, Kalshi, Moomoo and Gillibrand headlines tie a foreign event to Norway without source support", () => {
  for (const part of ["tidligere-binance", "norske-kryptoborser", "moomoo", "norsk-krypto-regulering"]) assert(caseOf(part).norway.includes("title"), part);
  // The real parties the source names are not flagged.
  for (const [part, name] of [["tidligere-binance", "Binance"], ["tidligere-binance", "KAST"], ["tidligere-binance", "Jaffe"], ["moomoo", "Kalshi"], ["norsk-krypto-regulering", "Gillibrand"]]) {
    assert(!caseOf(part!).names.includes(name!), `${part}:${name}`);
  }
});
Deno.test("Gate J: all five verified examples end in REVIEW_REQUIRED on the new checks, never PUBLISH", () => {
  const sec = SOURCE_REGISTRY.find((s) => s.id === "sec")!;
  for (const c of jurisdiction) {
    // Even from an approved foreign primary source with every other control passed.
    const out = evaluateEditorialGate(gateInput(`${c.lead}\n\n### Bakgrunn\nTekst.`, { source: sec, sourceUrl: "https://www.sec.gov/newsroom/press-releases/2026-1", archivedSources: ["https://www.sec.gov/newsroom/press-releases/2026-1"], evidence: c.evidence, title: c.title, metaDescription: c.metaDescription }));
    assertEquals(out.decision, "REVIEW_REQUIRED", c.slug);
    assert(out.review.some((r) => r.startsWith("norwegian_attribution_unsupported:") || r.startsWith("unverified_named_party:")), c.slug);
    assert(out.assessment.unverifiedClaims.some((r) => /^(norwegian_attribution_unsupported|unverified_named_party)/.test(r)), c.slug);
  }
});
Deno.test("Gate J: aliases, compounds and Norwegian context analysis are not flagged; a source naming Norway is left to the editor's other checks", () => {
  const sec = SOURCE_REGISTRY.find((s) => s.id === "sec")!;
  const evidence = "The Federal Reserve held its policy rate. Congress is debating AI rules, said Jerome Powell. China was mentioned.";
  assertEquals(unverifiedNamedParties("Powell: Kongressen må se på KI", "Fed-sjef Jerome Powell viser til Kina.", "", evidence, sec), []);
  assertEquals(unverifiedNamedParties("Powell og Yellen advarer", "", "", evidence, sec), ["Yellen"]);
  assertEquals(unsupportedNorwegianAttribution("Fed holder renten: dette betyr det for norske lån", "Beslutningen kan få betydning for norske renter.", "", evidence, sec), []);
  assertEquals(unsupportedNorwegianAttribution("Fed holder renten i Norge", "Norske banker følger etter.", "", evidence, sec), ["title", "description"]);
  assertEquals(unsupportedNorwegianAttribution("Fed holder renten i Norge", "", "", `${evidence} Norway's central bank also held.`, sec), []);
});
Deno.test("Gate J: Norwegian primary sources are not subject to the attribution check and the SSB draft still passes", () => {
  assert(source?.norwegian);
  assertEquals(unsupportedNorwegianAttribution(corrected.title, corrected.metaDescription, leadOf(corrected.content), pilot.evidence, source), []);
  assertEquals(unverifiedNamedParties(corrected.title, corrected.metaDescription, leadOf(corrected.content), pilot.evidence, source), []);
  assertEquals(unverifiedNamedParties(pilot.title, pilot.metaDescription, leadOf(pilot.content), pilot.evidence, source), []);
  const nb = SOURCE_REGISTRY.find((s) => s.id === "norges-bank")!;
  const nbEvidence = "Norges Banks komité for pengepolitikk og finansiell stabilitet har besluttet å holde styringsrenten uendret, sier sentralbanksjef Ida Wolden Bache.";
  assertEquals(unverifiedNamedParties("Norges Bank holder styringsrenten uendret", "Sentralbanksjef Ida Wolden Bache viser til inflasjonen.", "## Norges Bank holder renten\n\n**Ingress:** Norges Bank holdt styringsrenten uendret, ifølge sentralbanksjef Ida Wolden Bache.", nbEvidence, nb), []);
  assertEquals(unsupportedNorwegianAttribution("Norges Bank holder styringsrenten uendret", "Norske husholdninger får uendret rente.", "", nbEvidence, nb), []);
});

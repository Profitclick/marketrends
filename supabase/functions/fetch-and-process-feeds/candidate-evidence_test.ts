import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { pilotEligible, readPrimaryEvidence, registryObservations } from "./candidate-evidence.ts";
import { discover, DISCOVERY_MIN_SCORE } from "./discovery.ts";

const NOW = Date.parse("2026-12-10T02:00:00Z");
const SSB = { title: "Høye olje- og gasspriser trakk opp BNI", link: "https://www.ssb.no/nasjonalregnskap-og-konjunkturer/artikler/bni", description: "BNI økte i 3. kvartal.", pubDate: "Wed, 09 Dec 2026 07:00:00 GMT" };
const body = "Bruttonasjonalinntekten økte i tredje kvartal ifølge nasjonalregnskapet. ".repeat(20);
const page = (text: string, url: string, type = "text/html; charset=utf-8", status = 200) => {
  const response = new Response(`<html><body><main><p>${text}</p></main></body></html>`, { status, headers: { "content-type": type } });
  Object.defineProperty(response, "url", { value: url });
  return response;
};

Deno.test("a short RSS summary with enough source-page evidence is registered with the discovery score", async () => {
  const found = discover([SSB], { now: NOW });
  assertEquals(found.filter(pilotEligible).length, 1);
  const batch = await registryObservations([{ feedId: "f1", item: SSB }], found,
    (link) => readPrimaryEvidence(link, 6000, () => Promise.resolve(page(body, link))));
  assertEquals(batch.observations.length, 1);
  assertEquals(batch.observations[0].pre_score, found[0].score);
  assertEquals(batch.observations[0].pre_score! >= DISCOVERY_MIN_SCORE, true);
  assertEquals(batch.observations[0].evidence_chars >= 800, true);
  assertEquals(batch.evidence[0].reason, null);
});

Deno.test("a thin source page is recorded with too little evidence, never padded from the feed", async () => {
  const batch = await registryObservations([{ feedId: "f1", item: SSB }], discover([SSB], { now: NOW }),
    (link) => readPrimaryEvidence(link, 6000, () => Promise.resolve(page("Kort tekst.", link))));
  assertEquals(batch.observations[0].evidence_chars < 800, true);
  assertEquals(batch.evidence[0].reason, "insufficient_evidence");
});

Deno.test("items discovery does not select are not sent to the registry and their pages are not read", async () => {
  const stale = { ...SSB, link: "https://www.ssb.no/gammel", pubDate: "Tue, 01 Dec 2026 07:00:00 GMT" };
  const press = { title: "Norges Bank holder styringsrenten uendret", link: "https://e24.no/i/abc", description: "", pubDate: SSB.pubDate };
  let reads = 0;
  const batch = await registryObservations(
    [{ feedId: "f1", item: stale }, { feedId: "f2", item: press }], discover([stale, press], { now: NOW }),
    () => { reads++; return Promise.resolve({ text: body, reason: null }); });
  assertEquals([batch.observations.length, reads, batch.not_selected_by_discovery], [0, 0, 2]);
});

Deno.test("evidence is refused when the page ends on another host, path, type or status, or times out", async () => {
  const read = (response: () => Promise<Response>, link = SSB.link) => readPrimaryEvidence(link, 6000, response, 50);
  assertEquals((await read(() => Promise.resolve(page(body, "https://example.com/bni")))).reason, "final_host_not_permitted");
  assertEquals((await read(() => Promise.resolve(page(body, "http://www.ssb.no/bni")))).reason, "final_host_not_permitted");
  assertEquals((await read(() => Promise.resolve(page(body, "https://www.federalreserve.gov/aboutthefed.htm")),
    "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm")).reason, "final_host_not_permitted");
  assertEquals((await read(() => Promise.resolve(page(body, SSB.link, "application/pdf")))).reason, "not_html");
  assertEquals((await read(() => Promise.resolve(page(body, SSB.link, "text/html", 404)))).reason, "http_404");
  assertEquals((await read(() => Promise.reject(new DOMException("timeout", "TimeoutError")))).reason, "source_unavailable");
  let called = false;
  const outside = await read(() => { called = true; return Promise.resolve(page(body, "https://e24.no/x")); }, "https://e24.no/x");
  assertEquals([outside.reason, outside.text, called], ["source_not_permitted", "", false]);
});

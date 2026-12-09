import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildCoverageIndex, coverageFor, isProtected, selectWritable, slugify } from "./coverage.ts";

const filler = Array.from({ length: 2600 }, (_, i) => `Kvartalsrapport nummer ${i} fra et selskap`);

Deno.test("coverage sees articles beyond the first 2,000", () => {
  const idx = buildCoverageIndex({
    articleTitles: [...filler, "Hva er stablecoin"], evergreen: [], intents: [],
  });
  assertEquals(idx.articleCount, 2601);
  const hit = coverageFor("Hva er stablecoin", "hva-er-stablecoin", idx);
  assertEquals(hit.duplicate, "article:1.00");
  assertEquals(hit.coverage, 95);
});

Deno.test("an uncovered keyword stays open with a low coverage score", () => {
  const idx = buildCoverageIndex({ articleTitles: filler, evergreen: [], intents: [] });
  const miss = coverageFor("Hva er tokenisering", "hva-er-tokenisering", idx);
  assertEquals(miss.duplicate, undefined);
  assert(miss.coverage < 50);
});

Deno.test("a guide, knowledge page or comparison at the same URL or title is a duplicate", () => {
  const idx = buildCoverageIndex({
    articleTitles: [],
    evergreen: [
      { type: "guide", slug: "guide-til-bitcoin", title: "Slik kommer du i gang med Bitcoin" },
      { type: "knowledge", slug: "hva-er-ethereum-forklart", title: "Hva er Ethereum?" },
      { type: "comparison", slug: "nvidia-vs-amd", title: "Nvidia vs AMD: AI-brikker" },
    ],
    intents: [],
  });
  assertEquals(coverageFor("Guide til Bitcoin", "guide-til-bitcoin", idx).duplicate, "guide:guide-til-bitcoin");
  assertEquals(coverageFor("Hva er Ethereum", "hva-er-ethereum", idx).duplicate, "knowledge:hva-er-ethereum-forklart");
  assertEquals(coverageFor("Nvidia vs AMD", "nvidia-vs-amd", idx).duplicate, "comparison:nvidia-vs-amd");
});

Deno.test("a live intent with the same keyword at another URL blocks a competing URL", () => {
  const idx = buildCoverageIndex({
    articleTitles: [], evergreen: [],
    intents: [
      { target_slug: "bitcoin-forklart", keyword: "Hva er Bitcoin", content_status: "published" },
      { target_slug: "hva-er-solana", keyword: "Hva er Solana", content_status: "pending" },
    ],
  });
  assertEquals(coverageFor("Hva er Bitcoin", "hva-er-bitcoin", idx).duplicate, "intent:bitcoin-forklart");
  // a pending intent is the same backlog row, not a competitor
  assertEquals(coverageFor("Hva er Solana", "hva-er-solana", idx).duplicate, undefined);
});

Deno.test("recompute never rewrites published, running, queued or failed intents", () => {
  const idx = buildCoverageIndex({
    articleTitles: [], evergreen: [],
    intents: [
      { target_slug: "a", keyword: "A", content_status: "published" },
      { target_slug: "b", keyword: "B", content_status: "generating" },
      { target_slug: "c", keyword: "C", content_status: "queued" },
      { target_slug: "d", keyword: "D", content_status: "failed" },
      { target_slug: "e", keyword: "E", content_status: "pending" },
      { target_slug: "f", keyword: "F", content_status: "skipped" },
    ],
  });
  const rows = ["a", "b", "c", "d", "e", "f", "g"].map((s) => ({ target_slug: s, content_status: "pending" }));
  const { writable, preserved } = selectWritable(rows, idx);
  assertEquals(writable.map((r) => r.target_slug), ["e", "f", "g"]);
  assertEquals(preserved.map((r) => r.content_status), ["published", "generating", "queued", "failed"]);
  assert(isProtected("published") && !isProtected("pending"));
});

Deno.test("Norwegian letters normalize consistently", () => {
  assertEquals(slugify("Hva er Økonomi og Åpen bank?"), "hva-er-okonomi-og-apen-bank");
});

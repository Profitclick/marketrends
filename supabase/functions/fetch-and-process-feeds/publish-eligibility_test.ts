import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { evaluatePublishEligibility } from "./publish-eligibility.ts";

const base = {
  qualityScore: 0.92,
  scoreSource: 'ai',
  preScore: 0.70,
  title: 'Norsk fintech vokser etter ny investeringsrunde',
  metaDescription: 'En ny investeringsrunde styrker norsk fintech og kan påvirke konkurransen, kapitaltilgangen og utviklingen i det norske markedet.',
  content: '## Ingress\n\n' + 'fakta '.repeat(470) + '\n\n### Norsk kontekst\nRelevant for norske aktører.\n\n### Konsekvenser\nDette kan endre markedet.',
  tagsLength: 5,
  sourceName: 'CNBC Top News',
  sourceEvidenceChars: 1600,
  semanticAvailable: true,
  semanticDecision: 'unique',
  autoPublishEnabled: true,
  publishedLast24h: 0,
  autoPublishedThisRun: 0,
};

Deno.test("eligible article passes all hard gates", () => {
  assertEquals(evaluatePublishEligibility(base).eligible, true);
});

Deno.test("insufficient source evidence blocks publishing", () => {
  const r = evaluatePublishEligibility({ ...base, sourceEvidenceChars: 300 });
  assertEquals(r.eligible, false);
  assertEquals(r.reasons.includes('insufficient_source_evidence'), true);
});

Deno.test("450-word publishing threshold is inclusive", () => {
  const draft = (words: number) => ({
    ...base, content: "fakta ".repeat(words - 3) + "Norsk kontekst Konsekvenser",
  });
  assertEquals(evaluatePublishEligibility(draft(449)).reasons, ["content_too_thin"]);
  assertEquals(evaluatePublishEligibility(draft(450)).eligible, true);
});

Deno.test("semantic failure fails closed for publishing", () => {
  const r = evaluatePublishEligibility({ ...base, semanticAvailable: false, semanticDecision: 'unavailable' });
  assertEquals(r.eligible, false);
  assertEquals(r.reasons.includes('semantic_dedup_unavailable'), true);
});

Deno.test("auto publish requires explicit opt-in", () => {
  const r = evaluatePublishEligibility({ ...base, autoPublishEnabled: false });
  assertEquals(r.eligible, false);
  assertEquals(r.reasons.includes('auto_publish_not_enabled'), true);
});

Deno.test("daily cap blocks scaled publishing", () => {
  const r = evaluatePublishEligibility({ ...base, publishedLast24h: 6 });
  assertEquals(r.eligible, false);
  assertEquals(r.reasons.includes('daily_publish_cap_reached'), true);
});

// Short-news profile: only a pilot whose persistent record names it gets the 350-word minimum.
const brief = (words: number) => ({ ...base, content: "fakta ".repeat(words - 3) + "Norsk kontekst Konsekvenser" });

Deno.test("short-news profile accepts a complete 350-word brief and still blocks 349 words", () => {
  assertEquals(evaluatePublishEligibility({ ...brief(349), contentProfile: "short_news" }).reasons, ["content_too_thin"]);
  assertEquals(evaluatePublishEligibility({ ...brief(350), contentProfile: "short_news" }).eligible, true);
});

Deno.test("the 16 Dec SSB brief (361 words) passes only under the short-news profile", () => {
  assertEquals(evaluatePublishEligibility(brief(361)).reasons, ["content_too_thin"]);
  assertEquals(evaluatePublishEligibility({ ...brief(361), contentProfile: "standard" }).reasons, ["content_too_thin"]);
  assertEquals(evaluatePublishEligibility({ ...brief(361), contentProfile: "short_news" }).eligible, true);
});

Deno.test("short-news profile waives nothing but the word count", () => {
  const short = { ...brief(361), contentProfile: "short_news" as const };
  const blocked = (over: Record<string, unknown>) => evaluatePublishEligibility({ ...short, ...over }).reasons;
  assertEquals(blocked({ sourceEvidenceChars: 300 }), ["insufficient_source_evidence"]);
  assertEquals(blocked({ sourceApprovedForAutoPublish: false }), ["source_not_trusted_for_auto_publish"]);
  assertEquals(blocked({ semanticDecision: "merge" }), ["semantic_duplicate_or_merge"]);
  assertEquals(blocked({ semanticAvailable: false, semanticDecision: "unavailable" }), ["semantic_dedup_unavailable", "semantic_duplicate_or_merge"]);
  assertEquals(blocked({ qualityScore: 0.5 }), ["quality_score_below_threshold"]);
  assertEquals(blocked({ autoPublishEnabled: false }), ["auto_publish_not_enabled"]);
  assertEquals(blocked({ content: "fakta ".repeat(360) + "Konsekvenser" }), ["missing_norwegian_context"]);
  assertEquals(blocked({ content: "fakta ".repeat(360) + "Norsk kontekst" }), ["missing_consequences_section"]);
});

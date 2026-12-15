import { describe, expect, test } from "bun:test";
import { approvedArticleImage, cardImage, createImageLedger, resolveArticleImages, type ArticleImageInput } from "../src/utils/articleImages";

const article = (overrides: Partial<ArticleImageInput> = {}): ArticleImageInput => ({
  id: "article-1",
  title: "Ny AI-analyse fra norsk teknologisektor",
  category: "Teknologi & AI",
  image_url: null,
  tags: [],
  ...overrides,
});

describe("image rights policy", () => {
  test("only documented illustrations are approved; a host name alone never is", () => {
    expect(approvedArticleImage("https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=675&fit=crop")).toBeTruthy();
    expect(approvedArticleImage("https://images.unsplash.com/photo-0000000000000-abcdef123456?w=1200")).toBeNull();
    expect(approvedArticleImage("https://cdn.sanity.io/images/x/y.jpg")).toBeNull();
    expect(approvedArticleImage("/images/local-copy.jpg")).toBeNull();
    expect(approvedArticleImage("data:image/png;base64,AAAA")).toBeNull();
    expect(approvedArticleImage(null)).toBeNull();
  });

  test("an unverified feed image is never shown on a card or in a deduplicated list", () => {
    const feed = article({ image_url: "https://images.mktw.net/im-123/social" });
    expect(cardImage(feed)).toContain("images.unsplash.com");
    const resolved = resolveArticleImages([feed]).get("article-1");
    expect(resolved?.usedFallback).toBe(true);
    expect(approvedArticleImage(resolved?.src)).toBeTruthy();
    expect(approvedArticleImage(resolved?.fallbackSrc)).toBeTruthy();
  });
});

describe("category article images", () => {
  test("a documented original image is preserved", () => {
    const original = "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=675&fit=crop";
    const result = resolveArticleImages([article({ image_url: original })]).get("article-1");

    expect(result?.src).toBe(original);
    expect(result?.usedFallback).toBe(false);
  });

  test("only the first card uses a duplicated original image", () => {
    const original = "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&h=675&fit=crop";
    const result = resolveArticleImages([
      article({ id: "first", image_url: original }),
      article({ id: "second", title: "En annen sak", image_url: original }),
    ]);

    expect(result.get("first")?.src).toBe(original);
    expect(result.get("second")?.src).not.toBe(original);
    expect(result.get("second")?.usedFallback).toBe(true);
  });

  test("the same Unsplash photograph with another crop is still a duplicate", () => {
    const result = resolveArticleImages([
      article({ id: "first", image_url: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=675&fit=crop" }),
      article({ id: "second", image_url: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&h=400&fit=crop" }),
    ]);

    expect(result.get("second")?.usedFallback).toBe(true);
    expect(result.get("second")?.src).not.toContain("photo-1518770660439-4636190af475");
  });

  test("missing images use deterministic, topic-relevant fallbacks", () => {
    const bitcoin = article({ id: "bitcoin", title: "Bitcoin-utvinning i norsk kraftmarked", tags: ["krypto"] });
    const first = resolveArticleImages([bitcoin]).get("bitcoin")?.src;
    const second = resolveArticleImages([{ ...bitcoin }]).get("bitcoin")?.src;

    expect(first).toBe(second);
    expect(first).toBeTruthy();
    expect(resolveArticleImages([article({ ...bitcoin, title: "Helsevesenet får ny AI-løsning", tags: [] })]).get("bitcoin")?.src).not.toBe(first);
  });

  test.each([
    "Teknologi & AI",
    "Krypto & Trading",
    "Finans & Marked",
    "Gründer & Startups",
    "Penger & Karriere",
    "Trender & Analyse",
    "Guider & Forklart",
  ])("all 24 cards have unique fallbacks in %s", (category) => {
    const articles = Array.from({ length: 24 }, (_, index) => article({
      id: `${category}-${index}`,
      title: `Redaksjonell sak nummer ${index}`,
      category,
    }));
    const result = resolveArticleImages(articles);
    const sources = articles.map((item) => result.get(item.id)?.src);

    expect(new Set(sources).size).toBe(24);
  });

  test("fallback selection avoids photographs already used by original articles", () => {
    const fallback = resolveArticleImages([article()]).get("article-1")?.src as string;
    const original = article({ id: "original", title: "Originalfoto", image_url: fallback });
    const missing = article({ id: "missing", title: "Mangler foto" });
    const result = resolveArticleImages([original, missing]);

    expect(result.get("original")?.src).toBe(fallback);
    expect(result.get("missing")?.src).not.toBe(fallback);
  });

  test("broken original images have distinct error fallbacks", () => {
    const articles = Array.from({ length: 6 }, (_, index) => article({
      id: `original-${index}`,
      title: `Originalsak ${index}`,
      image_url: `https://media.example.com/original-${index}.jpg`,
    }));
    const result = resolveArticleImages(articles);
    const fallbacks = articles.map((item) => result.get(item.id)?.fallbackSrc);

    expect(new Set(fallbacks).size).toBe(articles.length);
  });

  test("resolution does not mutate the article list", () => {
    const articles = [article(), article({ id: "article-2", title: "Ny sak" })];
    const snapshot = structuredClone(articles);

    resolveArticleImages(articles);
    expect(articles).toEqual(snapshot);
  });
});

describe("one page, one use per image", () => {
  const photo = (src?: string) => src?.split("?")[0];
  const section = (name: string, count: number, category: string) =>
    Array.from({ length: count }, (_, index) => article({ id: `${name}-${index}`, title: `Sak ${name} ${index}`, category }));

  test("sections that load separately never show the same image", () => {
    const ledger = createImageLedger();
    const primary = section("primary", 14, "Teknologi & AI");
    const recommended = section("recommended", 4, "Teknologi & AI");
    const central = section("central", 4, "Teknologi & AI");
    const shown = [
      ...ledger.resolve("primary", primary).values(),
      ...ledger.resolve("central", central).values(),
      ...ledger.resolve("recommended", recommended).values(),
    ].map((image) => photo(image.src));

    expect(shown.length).toBe(22);
    expect(new Set(shown).size).toBe(22);
  });

  test("the same article in two sections still gets two different images", () => {
    const ledger = createImageLedger();
    const story = article({ id: "same" });
    const first = ledger.resolve("primary", [story]).get("same")?.src;
    const second = ledger.resolve("central", [story]).get("same")?.src;
    expect(photo(second)).not.toBe(photo(first));
  });

  test("a section that resolves again keeps its own images", () => {
    const ledger = createImageLedger();
    const cards = section("primary", 6, "Finans & Marked");
    const first = [...ledger.resolve("primary", cards).values()].map((image) => image.src);
    ledger.resolve("central", section("central", 4, "Finans & Marked"));
    expect([...ledger.resolve("primary", cards).values()].map((image) => image.src)).toEqual(first);
  });

  test("a topic with more stories than photographs borrows an approved image instead of repeating one", () => {
    const cards = section("many", 40, "Krypto & Trading");
    const sources = [...resolveArticleImages(cards).values()].map((image) => image.src);
    expect(new Set(sources.map(photo)).size).toBe(40);
    for (const src of sources) expect(approvedArticleImage(src)).toBeTruthy();
  });

  test("the story's subject, not only its section, chooses the illustration set", () => {
    const ai = resolveArticleImages([article({ id: "x", title: "Nvidia varsler nye AI-brikker", category: "Finans & Marked" })]).get("x")?.src;
    const tech = resolveArticleImages([article({ id: "x", title: "Nvidia varsler nye AI-brikker", category: "Teknologi & AI" })]).get("x")?.src;
    expect(ai).toBe(tech);
  });
});

describe("vertical and topic pages", () => {
  const sameCategory = (count: number, category: string): ArticleImageInput[] =>
    Array.from({ length: count }, (_, index) =>
      article({ id: `v-${index}`, title: `Sak nummer ${index}`, category }),
    );

  test("every card on a vertical page gets its own photograph", () => {
    for (const category of ["Teknologi & AI", "Krypto & Trading", "Finans & Marked"]) {
      const resolved = resolveArticleImages(sameCategory(12, category));
      const shown = [...resolved.values()].map((image) => image.src.split("?")[0]);
      expect(new Set(shown).size).toBe(12);
      shown.forEach((src) => expect(approvedArticleImage(src)).toBeTruthy());
    }
  });

  test("a topic page's featured story and its 14 cards never share a photograph", () => {
    const resolved = resolveArticleImages(sameCategory(15, "Krypto & Trading"));
    const shown = [...resolved.values()].map((image) => image.src.split("?")[0]);
    expect(new Set(shown).size).toBe(15);
  });
});

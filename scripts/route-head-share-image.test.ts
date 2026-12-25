import { describe, expect, test } from "bun:test";
import { toTanStackHead } from "../src/lib/routeHead";
import { BRAND_SHARE_IMAGE, getCategoryFallbackImage } from "../src/utils/seo";

function shareImages(ogImage?: string) {
  return toTanStackHead({
    title: "Markedsnyheter",
    description: "Norske markedsnyheter og forklaringer.",
    canonicalUrl: "https://marketrends.no/",
    ...(ogImage === undefined ? {} : { ogImage }),
  }).meta.filter((tag) =>
    ("property" in tag && tag.property === "og:image") ||
    ("name" in tag && tag.name === "twitter:image"),
  ).map((tag) => "content" in tag ? tag.content : undefined);
}

describe("approved HTTPS share images", () => {
  test("uses the publication's fully qualified brand image by default", () => {
    expect(BRAND_SHARE_IMAGE.startsWith("https://")).toBe(true);
    expect(shareImages()).toEqual([BRAND_SHARE_IMAGE, BRAND_SHARE_IMAGE]);
  });
  test.each([
    "//images.example.com/share.png",
    "images.example.com/share.png",
    "/share.png",
    "http://images.example.com/share.png",
    "javascript:alert(1)",
    "https://images.example.com/unapproved.png",
  ])("rejects invalid or unapproved override %s", (image) => {
    expect(shareImages(image)).toEqual([BRAND_SHARE_IMAGE, BRAND_SHARE_IMAGE]);
  });
  test("preserves an approved HTTPS illustration on both platforms", () => {
    const image = getCategoryFallbackImage("Finans & Marked", 0);
    expect(shareImages(image)).toEqual([image, image]);
  });
});
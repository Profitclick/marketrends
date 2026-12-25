import { describe, expect, test } from "bun:test";
import { withBrandSuffix } from "../src/lib/routeHead";

describe("page title brand suffix", () => {
  test("adds the brand once when the title has none", () => {
    expect(withBrandSuffix("Styringsrenten holdes uendret")).toBe("Styringsrenten holdes uendret | Marketrends.no");
  });
  test("replaces an existing Marketrends suffix", () => {
    expect(withBrandSuffix("Kunstig intelligens | Marketrends")).toBe("Kunstig intelligens | Marketrends.no");
  });
  test("keeps a single Marketrends.no suffix", () => {
    expect(withBrandSuffix("Kunstig intelligens | Marketrends.no")).toBe("Kunstig intelligens | Marketrends.no");
  });
  test("collapses a doubled suffix", () => {
    expect(withBrandSuffix("Krypto | Marketrends | Marketrends.no")).toBe("Krypto | Marketrends.no");
  });
  test("leaves the brand inside a title untouched", () => {
    expect(withBrandSuffix("Om Marketrends.no og redaksjonen")).toBe("Om Marketrends.no og redaksjonen | Marketrends.no");
  });
});

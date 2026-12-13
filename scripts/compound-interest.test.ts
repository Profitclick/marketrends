import { expect, test } from "bun:test";
import { calculateCompoundInterest, validateCompoundInput } from "../src/lib/tools/compoundInterest";
import { formatDecimal, formatKr } from "../src/lib/tools/formatNumber";
import { TOOLS } from "../src/lib/tools/registry";
import { PUBLIC_STATIC } from "./sitemap-lib.mjs";

test("engangsbeløp: 100 000 kr til 5 % i 10 år blir 162 889 kr", () => {
  const r = calculateCompoundInterest({ initialCapital: 100_000, monthlyContribution: 0, annualRatePercent: 5, years: 10 });
  expect(Math.round(r.finalValue)).toBe(162_889);
  expect(r.totalContributions).toBe(100_000);
  expect(Math.round(r.totalGrowth)).toBe(62_889);
});

test("uten avkastning er sluttverdien lik summen av innskuddene", () => {
  const r = calculateCompoundInterest({ initialCapital: 0, monthlyContribution: 1_000, annualRatePercent: 0, years: 5 });
  expect(r.finalValue).toBe(60_000);
  expect(r.totalGrowth).toBe(0);
});

test("månedlig sparing: 1 000 kr i ett år til 12 % effektiv rente", () => {
  const r = calculateCompoundInterest({ initialCapital: 0, monthlyContribution: 1_000, annualRatePercent: 12, years: 1 });
  expect(r.totalContributions).toBe(12_000);
  // Annuitetsformel med innskudd ved månedsslutt: 1 000 × 0,12 / månedsrente ≈ 12 646,5
  expect(r.finalValue).toBeGreaterThan(12_646);
  expect(r.finalValue).toBeLessThan(12_647);
});

test("årstabellen har én rad per år og går opp med sluttverdien", () => {
  const r = calculateCompoundInterest({ initialCapital: 50_000, monthlyContribution: 2_500, annualRatePercent: 6, years: 15 });
  expect(r.yearly).toHaveLength(15);
  expect(r.yearly.map((y) => y.year)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  const last = r.yearly[14]!;
  expect(last.value).toBe(r.finalValue);
  expect(last.contributions).toBe(50_000 + 2_500 * 12 * 15);
  for (const y of r.yearly) expect(y.contributions + y.growth).toBeCloseTo(y.value, 6);
});

test("gyldige verdier i norsk skrivemåte godtas", () => {
  const v = validateCompoundInput({ initialCapital: "100 000", monthlyContribution: "2000", annualRatePercent: "7,5", years: "20" });
  expect(v).toEqual({ ok: true, values: { initialCapital: 100_000, monthlyContribution: 2_000, annualRatePercent: 7.5, years: 20 } });
});

test("ugyldige verdier gir feil per felt og ingen beregning", () => {
  const cases: [string, string, string, string][] = [
    ["-1", "", "abc", "0"],
    ["1000000001", "10000001", "101", "61"],
    ["1e5", "1.000,5", "7%", "2,5"],
  ];
  for (const [initialCapital, monthlyContribution, annualRatePercent, years] of cases) {
    const v = validateCompoundInput({ initialCapital, monthlyContribution, annualRatePercent, years });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["annualRatePercent", "initialCapital", "monthlyContribution", "years"]);
  }
});

test("tallformat er fast og norsk", () => {
  expect(formatKr(1_234_567.4)).toBe("1\u00a0234\u00a0567\u00a0kr");
  expect(formatKr(0)).toBe("0\u00a0kr");
  expect(formatDecimal(7.5)).toBe("7,5");
  expect(formatDecimal(7)).toBe("7");
});

test("hvert publisert verktøy har unik adresse og står i nettstedskartet", () => {
  const slugs = TOOLS.flatMap((t) => (t.status === "live" ? [t.slug] : []));
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const slug of slugs) expect(PUBLIC_STATIC).toContain(`/tools/${slug}`);
  expect(PUBLIC_STATIC.filter((p) => p.startsWith("/tools/")).sort()).toEqual(slugs.map((s) => `/tools/${s}`).sort());
});

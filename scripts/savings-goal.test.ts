import { expect, test } from "bun:test";
import { calculateCompoundInterest } from "../src/lib/tools/compoundInterest";
import { calculateSavingsGoal, validateSavingsGoalInput } from "../src/lib/tools/savingsGoal";

test("uten avkastning: 120 000 kr på 10 år krever 1 000 kr i måneden", () => {
  const r = calculateSavingsGoal({ targetAmount: 120_000, initialCapital: 0, annualRatePercent: 0, years: 10 });
  expect(r.requiredMonthly).toBe(1_000);
  expect(r.alreadyAchieved).toBe(false);
  expect(r.projection.finalValue).toBe(120_000);
  expect(r.projection.totalGrowth).toBe(0);
});

test("uten avkastning trekkes startkapitalen fra, og beløpet rundes opp", () => {
  const r = calculateSavingsGoal({ targetAmount: 100_000, initialCapital: 40_000, annualRatePercent: 0, years: 1 });
  expect(r.exactMonthly).toBe(5_000);
  expect(r.requiredMonthly).toBe(5_000);
  const odd = calculateSavingsGoal({ targetAmount: 100_000, initialCapital: 0, annualRatePercent: 0, years: 7 });
  expect(odd.requiredMonthly).toBe(1_191); // 100 000 / 84 = 1 190,48
  expect(odd.projection.finalValue).toBeGreaterThanOrEqual(100_000);
});

test("avrundingen gir aldri et beløp som er for lavt, og aldri mer enn én krone for høyt", () => {
  const cases = [
    { targetAmount: 500_000, initialCapital: 50_000, annualRatePercent: 5, years: 10 },
    { targetAmount: 1_000_000, initialCapital: 100_000, annualRatePercent: 7, years: 20 },
    { targetAmount: 3_000_000, initialCapital: 0, annualRatePercent: 3.5, years: 30 },
    { targetAmount: 25_000, initialCapital: 1_000, annualRatePercent: 12, years: 1 },
  ];
  for (const input of cases) {
    const r = calculateSavingsGoal(input);
    const project = (monthlyContribution: number) =>
      calculateCompoundInterest({ initialCapital: input.initialCapital, monthlyContribution, annualRatePercent: input.annualRatePercent, years: input.years });
    expect(Number.isInteger(r.requiredMonthly)).toBe(true);
    expect(r.requiredMonthly).toBeGreaterThanOrEqual(r.exactMonthly);
    expect(project(r.requiredMonthly).finalValue).toBeGreaterThanOrEqual(input.targetAmount);
    expect(project(r.requiredMonthly - 1).finalValue).toBeLessThan(input.targetAmount);
    expect(r.projection.finalValue).toBe(project(r.requiredMonthly).finalValue);
  }
});

test("omvendt regning: sluttverdien fra renters rente gir samme månedsbeløp tilbake", () => {
  const forward = calculateCompoundInterest({ initialCapital: 100_000, monthlyContribution: 2_000, annualRatePercent: 7, years: 20 });
  const back = calculateSavingsGoal({ targetAmount: Math.floor(forward.finalValue), initialCapital: 100_000, annualRatePercent: 7, years: 20 });
  expect(back.requiredMonthly).toBe(2_000);
});

test("målet er allerede nådd: 0 kr i månedlig sparing", () => {
  const equal = calculateSavingsGoal({ targetAmount: 100_000, initialCapital: 100_000, annualRatePercent: 0, years: 5 });
  expect(equal).toMatchObject({ requiredMonthly: 0, exactMonthly: 0, alreadyAchieved: true });
  const grows = calculateSavingsGoal({ targetAmount: 160_000, initialCapital: 100_000, annualRatePercent: 5, years: 10 });
  expect(grows.alreadyAchieved).toBe(true); // 100 000 kr vokser til 162 889 kr
  expect(grows.requiredMonthly).toBe(0);
  expect(grows.projection.totalContributions).toBe(100_000);
  const justShort = calculateSavingsGoal({ targetAmount: 163_000, initialCapital: 100_000, annualRatePercent: 5, years: 10 });
  expect(justShort.alreadyAchieved).toBe(false);
  expect(justShort.requiredMonthly).toBeGreaterThanOrEqual(1);
});

test("gyldige verdier i norsk skrivemåte godtas", () => {
  const v = validateSavingsGoalInput({ targetAmount: "500 000", initialCapital: "0", annualRatePercent: "4,5", years: "60" });
  expect(v).toEqual({ ok: true, values: { targetAmount: 500_000, initialCapital: 0, annualRatePercent: 4.5, years: 60 } });
});

test("ugyldige verdier gir feil per felt og ingen beregning", () => {
  const cases: [string, string, string, string][] = [
    ["0", "-1", "abc", "0"],
    ["1000000001", "1000000001", "101", "61"],
    ["", "1e5", "5%", "2,5"],
  ];
  for (const [targetAmount, initialCapital, annualRatePercent, years] of cases) {
    const v = validateSavingsGoalInput({ targetAmount, initialCapital, annualRatePercent, years });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["annualRatePercent", "initialCapital", "targetAmount", "years"]);
  }
});

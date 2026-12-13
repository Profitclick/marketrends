import { expect, test } from "bun:test";
import { calculateSalary, validateSalaryInput, type SalaryInput, type SalaryPeriod } from "../src/lib/tools/salary";

const base: SalaryInput = { amount: 300, period: "hour", weeklyHours: 37.5, weeksOff: 5, holidayPayBasis: null, holidayPayRatePercent: 10.2 };

test("300 kr i timen med 37,5 timer i uken", () => {
  const r = calculateSalary(base);
  expect(r.hourly).toBe(300);
  expect(r.weekly).toBe(11_250);
  expect(r.monthly).toBe(48_750);
  expect(r.annual).toBe(585_000);
  expect(r.contractualAnnualHours).toBe(1_950);
});

test("omvendt regning: uke, måned og år gir samme timelønn tilbake", () => {
  const forward = calculateSalary(base);
  const amounts: Record<SalaryPeriod, number> = { hour: forward.hourly, week: forward.weekly, month: forward.monthly, year: forward.annual };
  for (const period of Object.keys(amounts) as SalaryPeriod[]) {
    const back = calculateSalary({ ...base, period, amount: amounts[period] });
    expect(back.hourly).toBeCloseTo(300, 9);
    expect(back.annual).toBeCloseTo(585_000, 6);
  }
});

test("arbeidstiden per uke styrer avtalte timer, 1 950 er ikke fast", () => {
  const r = calculateSalary({ ...base, period: "year", amount: 520_000, weeklyHours: 40 });
  expect(r.contractualAnnualHours).toBe(2_080);
  expect(r.hourly).toBe(250);
  expect(r.monthly).toBeCloseTo(43_333.33, 2);
});

test("faktisk arbeidede timer skilles fra avtalte timer og endrer ikke omregningen", () => {
  const r = calculateSalary(base);
  expect(r.actualAnnualHours).toBe(1_762.5);
  expect(r.annualPerActualHour).toBeCloseTo(585_000 / 1_762.5, 9);
  const noLeave = calculateSalary({ ...base, weeksOff: 0 });
  expect(noLeave.actualAnnualHours).toBe(noLeave.contractualAnnualHours);
  expect(noLeave.annual).toBe(r.annual);
  expect(noLeave.hourly).toBe(r.hourly);
});

test("overtidstillegg på 40, 50 og 100 prosent av timelønnen", () => {
  const r = calculateSalary(base);
  expect(r.overtime.map((o) => o.supplementPercent)).toEqual([40, 50, 100]);
  expect(r.overtime.map((o) => Math.round(o.supplementPerHour))).toEqual([120, 150, 300]);
  expect(r.overtime.map((o) => Math.round(o.hourlyRate))).toEqual([420, 450, 600]);
});

test("feriepenger regnes av eget grunnlag og legges ikke til årslønnen", () => {
  const without = calculateSalary(base);
  expect(without.holidayPay).toBeNull();
  const withPay = calculateSalary({ ...base, holidayPayBasis: 500_000 });
  expect(withPay.holidayPay).toBeCloseTo(51_000, 6);
  expect(withPay.annual).toBe(without.annual);
  expect(calculateSalary({ ...base, holidayPayBasis: 500_000, holidayPayRatePercent: 12 }).holidayPay).toBeCloseTo(60_000, 6);
  expect(calculateSalary({ ...base, holidayPayBasis: 0 }).holidayPay).toBe(0);
});

test("gyldige verdier i norsk skrivemåte godtas, tomt feriepengegrunnlag er lov", () => {
  const v = validateSalaryInput({ amount: "600 000", period: "year", weeklyHours: "37,5", weeksOff: "5", holidayPayBasis: "", holidayPayRatePercent: "10,2" });
  expect(v).toEqual({ ok: true, values: { amount: 600_000, period: "year", weeklyHours: 37.5, weeksOff: 5, holidayPayBasis: null, holidayPayRatePercent: 10.2 } });
  const withBasis = validateSalaryInput({ amount: "285,50", period: "hour", weeklyHours: "40", weeksOff: "0", holidayPayBasis: "480000", holidayPayRatePercent: "12" });
  expect(withBasis.ok && withBasis.values.holidayPayBasis).toBe(480_000);
});

test("ugyldige verdier gir feil per felt og ingen beregning", () => {
  const cases: [string, string, string, string, string][] = [
    ["0", "0", "52", "-1", "26"],
    ["100000001", "81", "abc", "1e6", "10.2.1"],
    ["", "37.5t", "-1", "x", ""],
  ];
  for (const [amount, weeklyHours, weeksOff, holidayPayBasis, holidayPayRatePercent] of cases) {
    const v = validateSalaryInput({ amount, period: "month", weeklyHours, weeksOff, holidayPayBasis, holidayPayRatePercent });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["amount", "holidayPayBasis", "holidayPayRatePercent", "weeklyHours", "weeksOff"]);
  }
});

// Lønnsomregning: brutto timelønn, ukelønn, månedslønn og årslønn. Ingen skatt, ingen nettolønn.
import { checkNumber, type NumberRule } from "./fields";

export type SalaryPeriod = "hour" | "week" | "month" | "year";
export const SALARY_PERIODS: SalaryPeriod[] = ["hour", "week", "month", "year"];
export const WEEKS_PER_YEAR = 52;
export const MONTHS_PER_YEAR = 12;
/** 40 % er lovens minste overtidstillegg. 50 % og 100 % er vanlige avtalte satser. */
export const OVERTIME_SUPPLEMENTS = [40, 50, 100] as const;

export interface SalaryInput {
  amount: number; // brutto kr i valgt periode
  period: SalaryPeriod;
  weeklyHours: number; // avtalt arbeidstid per uke
  weeksOff: number; // uker med ferie og annen fri per år
  holidayPayBasis: number | null; // feriepengegrunnlag i kr, null = ikke oppgitt
  holidayPayRatePercent: number;
}

export interface OvertimeRate { supplementPercent: number; supplementPerHour: number; hourlyRate: number }

export interface SalaryResult {
  hourly: number;
  weekly: number;
  monthly: number;
  annual: number;
  /** Avtalt arbeidstid per uke × 52 uker. */
  contractualAnnualHours: number;
  /** Avtalte timer minus ukene med ferie og fri. */
  actualAnnualHours: number;
  /** Årslønn delt på faktisk arbeidede timer. */
  annualPerActualHour: number;
  overtime: OvertimeRate[];
  /** Feriepengegrunnlag × sats. Legges ikke til årslønnen. */
  holidayPay: number | null;
}

export function calculateSalary(input: SalaryInput): SalaryResult {
  const contractualAnnualHours = input.weeklyHours * WEEKS_PER_YEAR;
  const annual =
    input.period === "hour" ? input.amount * contractualAnnualHours
    : input.period === "week" ? input.amount * WEEKS_PER_YEAR
    : input.period === "month" ? input.amount * MONTHS_PER_YEAR
    : input.amount;
  const hourly = annual / contractualAnnualHours;
  const actualAnnualHours = input.weeklyHours * (WEEKS_PER_YEAR - input.weeksOff);
  return {
    hourly,
    weekly: annual / WEEKS_PER_YEAR,
    monthly: annual / MONTHS_PER_YEAR,
    annual,
    contractualAnnualHours,
    actualAnnualHours,
    annualPerActualHour: annual / actualAnnualHours,
    overtime: OVERTIME_SUPPLEMENTS.map((supplementPercent) => ({
      supplementPercent,
      supplementPerHour: (hourly * supplementPercent) / 100,
      hourlyRate: hourly * (1 + supplementPercent / 100),
    })),
    holidayPay: input.holidayPayBasis === null ? null : (input.holidayPayBasis * input.holidayPayRatePercent) / 100,
  };
}

export type SalaryNumberField = "amount" | "weeklyHours" | "weeksOff" | "holidayPayBasis" | "holidayPayRatePercent";
export type SalaryRawInput = Record<SalaryNumberField, string> & { period: SalaryPeriod };
export type SalaryErrors = Partial<Record<SalaryNumberField, string>>;

export const SALARY_LIMITS: Record<SalaryNumberField, NumberRule> = {
  amount: { min: 1, max: 100_000_000 },
  weeklyHours: { min: 1, max: 80 },
  weeksOff: { min: 0, max: 51 },
  holidayPayBasis: { min: 0, max: 1_000_000_000 },
  holidayPayRatePercent: { min: 0, max: 25 },
};

const MESSAGES: Record<SalaryNumberField, string> = {
  amount: "Skriv et beløp mellom 1 og 100 000 000 kr.",
  weeklyHours: "Skriv en arbeidstid mellom 1 og 80 timer per uke.",
  weeksOff: "Skriv et antall uker mellom 0 og 51.",
  holidayPayBasis: "Skriv et beløp mellom 0 og 1 000 000 000 kr, eller la feltet stå tomt.",
  holidayPayRatePercent: "Skriv en sats mellom 0 og 25 prosent.",
};

export function validateSalaryInput(
  raw: SalaryRawInput,
): { ok: true; values: SalaryInput } | { ok: false; errors: SalaryErrors } {
  const errors: SalaryErrors = {};
  const read = (field: SalaryNumberField): number => {
    const value = checkNumber(raw[field], SALARY_LIMITS[field]);
    if (value === null) errors[field] = MESSAGES[field];
    return value ?? 0;
  };
  const amount = read("amount");
  const weeklyHours = read("weeklyHours");
  const weeksOff = read("weeksOff");
  const holidayPayRatePercent = read("holidayPayRatePercent");
  const holidayPayBasis = raw.holidayPayBasis.trim() === "" ? null : read("holidayPayBasis");
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, values: { amount, period: raw.period, weeklyHours, weeksOff, holidayPayBasis, holidayPayRatePercent } };
}

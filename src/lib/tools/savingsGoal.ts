// Sparemål: hvor mye må spares hver måned for å nå et beløp. Bygger på samme månedsregning som renters rente.
import { calculateCompoundInterest, monthlyRate, type CompoundResult } from "./compoundInterest";
import { checkNumber, type NumberRule } from "./fields";

export interface SavingsGoalInput {
  targetAmount: number; // kr
  initialCapital: number; // kr
  annualRatePercent: number; // årlig effektiv avkastning i prosent
  years: number; // hele år
}

export interface SavingsGoalResult {
  /** Hele kroner, rundet opp slik at målet nås. 0 når startkapitalen alene når målet. */
  requiredMonthly: number;
  /** Uavrundet beløp fra annuitetsformelen. */
  exactMonthly: number;
  alreadyAchieved: boolean;
  /** Utviklingen med det avrundede månedsbeløpet. */
  projection: CompoundResult;
}

export const SAVINGS_GOAL_LIMITS: Record<keyof SavingsGoalInput, NumberRule> = {
  targetAmount: { min: 1, max: 1_000_000_000 },
  initialCapital: { min: 0, max: 1_000_000_000 },
  annualRatePercent: { min: 0, max: 100 },
  years: { min: 1, max: 60, integer: true },
};

export type SavingsGoalField = keyof SavingsGoalInput;
export type SavingsGoalRawInput = Record<SavingsGoalField, string>;
export type SavingsGoalErrors = Partial<Record<SavingsGoalField, string>>;

export function calculateSavingsGoal(input: SavingsGoalInput): SavingsGoalResult {
  const project = (monthlyContribution: number) =>
    calculateCompoundInterest({
      initialCapital: input.initialCapital,
      monthlyContribution,
      annualRatePercent: input.annualRatePercent,
      years: input.years,
    });

  const withoutSaving = project(0);
  if (withoutSaving.finalValue >= input.targetAmount) {
    return { requiredMonthly: 0, exactMonthly: 0, alreadyAchieved: true, projection: withoutSaving };
  }

  const months = input.years * 12;
  const rate = monthlyRate(input.annualRatePercent);
  const remaining = input.targetAmount - withoutSaving.finalValue;
  const exactMonthly = rate === 0 ? remaining / months : (remaining * rate) / (Math.pow(1 + rate, months) - 1);

  // Rund opp til hele kroner, og kontroller mot selve månedsregningen at målet faktisk nås.
  let requiredMonthly = Math.ceil(exactMonthly);
  let projection = project(requiredMonthly);
  while (projection.finalValue < input.targetAmount) {
    requiredMonthly += 1;
    projection = project(requiredMonthly);
  }
  return { requiredMonthly, exactMonthly, alreadyAchieved: false, projection };
}

const MESSAGES: Record<SavingsGoalField, string> = {
  targetAmount: "Skriv et sparemål mellom 1 og 1 000 000 000 kr.",
  initialCapital: "Skriv et beløp mellom 0 og 1 000 000 000 kr.",
  annualRatePercent: "Skriv en avkastning mellom 0 og 100 prosent.",
  years: "Skriv et helt antall år mellom 1 og 60.",
};

export function validateSavingsGoalInput(
  raw: SavingsGoalRawInput,
): { ok: true; values: SavingsGoalInput } | { ok: false; errors: SavingsGoalErrors } {
  const errors: SavingsGoalErrors = {};
  const values: Partial<SavingsGoalInput> = {};
  for (const field of Object.keys(SAVINGS_GOAL_LIMITS) as SavingsGoalField[]) {
    const value = checkNumber(raw[field], SAVINGS_GOAL_LIMITS[field]);
    if (value === null) errors[field] = MESSAGES[field];
    else values[field] = value;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, values: values as SavingsGoalInput };
}

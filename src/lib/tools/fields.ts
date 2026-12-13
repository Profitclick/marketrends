// Felles feltkontroll for kalkulatorene: norsk tallskriving inn, tall innenfor grenser ut.
import { parseNorwegianNumber } from "./compoundInterest";

export interface NumberRule { min: number; max: number; integer?: boolean }

/** Returnerer tallet når det er gyldig, ellers null. */
export function checkNumber(raw: string, rule: NumberRule): number | null {
  const value = parseNorwegianNumber(raw);
  if (value === null || value < rule.min || value > rule.max) return null;
  if (rule.integer && !Number.isInteger(value)) return null;
  return value;
}

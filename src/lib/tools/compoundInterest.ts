// Renters rente: ren, deterministisk beregning. Ingen I/O, ingen dato, ingen avrunding underveis.

export interface CompoundInput {
  initialCapital: number; // kr
  monthlyContribution: number; // kr, settes inn ved slutten av hver måned
  annualRatePercent: number; // årlig effektiv avkastning i prosent
  years: number; // hele år
}

export interface CompoundYear {
  year: number;
  contributions: number; // startkapital + innskudd til og med dette året
  growth: number; // samlet avkastning til og med dette året
  value: number;
}

export interface CompoundResult {
  finalValue: number;
  totalContributions: number;
  totalGrowth: number;
  yearly: CompoundYear[];
}

export const COMPOUND_LIMITS = {
  initialCapital: { min: 0, max: 1_000_000_000 },
  monthlyContribution: { min: 0, max: 10_000_000 },
  annualRatePercent: { min: 0, max: 100 },
  years: { min: 1, max: 60 },
} as const;

export type CompoundField = keyof CompoundInput;
export type CompoundRawInput = Record<CompoundField, string>;
export type CompoundErrors = Partial<Record<CompoundField, string>>;

/** Månedsrente som gir nøyaktig den oppgitte årlige effektive renten. */
export function monthlyRate(annualRatePercent: number): number {
  return Math.pow(1 + annualRatePercent / 100, 1 / 12) - 1;
}

export function calculateCompoundInterest(input: CompoundInput): CompoundResult {
  const rate = monthlyRate(input.annualRatePercent);
  let value = input.initialCapital;
  let contributions = input.initialCapital;
  const yearly: CompoundYear[] = [];
  for (let year = 1; year <= input.years; year++) {
    for (let month = 0; month < 12; month++) {
      value = value * (1 + rate) + input.monthlyContribution;
      contributions += input.monthlyContribution;
    }
    yearly.push({ year, contributions, growth: value - contributions, value });
  }
  return { finalValue: value, totalContributions: contributions, totalGrowth: value - contributions, yearly };
}

/** Godtar norsk skrivemåte: mellomrom som tusenskille og komma som desimaltegn. */
export function parseNorwegianNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

const MESSAGES: Record<CompoundField, string> = {
  initialCapital: "Skriv et beløp mellom 0 og 1 000 000 000 kr.",
  monthlyContribution: "Skriv et beløp mellom 0 og 10 000 000 kr.",
  annualRatePercent: "Skriv en avkastning mellom 0 og 100 prosent.",
  years: "Skriv et helt antall år mellom 1 og 60.",
};

export function validateCompoundInput(
  raw: CompoundRawInput,
): { ok: true; values: CompoundInput } | { ok: false; errors: CompoundErrors } {
  const errors: CompoundErrors = {};
  const values: Partial<CompoundInput> = {};
  for (const field of Object.keys(COMPOUND_LIMITS) as CompoundField[]) {
    const value = parseNorwegianNumber(raw[field]);
    const { min, max } = COMPOUND_LIMITS[field];
    const wholeYears = field !== "years" || (value !== null && Number.isInteger(value));
    if (value === null || value < min || value > max || !wholeYears) errors[field] = MESSAGES[field];
    else values[field] = value;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, values: values as CompoundInput };
}

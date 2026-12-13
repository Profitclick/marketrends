import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GrowthChart, YearTable } from "@/components/tools/CompoundInterestCalculator";
import {
  calculateSavingsGoal, validateSavingsGoalInput,
  type SavingsGoalField, type SavingsGoalInput, type SavingsGoalRawInput, type SavingsGoalResult,
} from "@/lib/tools/savingsGoal";
import { formatDecimal, formatInteger, formatKr } from "@/lib/tools/formatNumber";

const DEFAULTS: SavingsGoalRawInput = { targetAmount: "500000", initialCapital: "50000", years: "10", annualRatePercent: "5" };

const FIELDS: { field: SavingsGoalField; label: string; unit: string; inputMode: "numeric" | "decimal" }[] = [
  { field: "targetAmount", label: "Sparemål", unit: "kr", inputMode: "numeric" },
  { field: "initialCapital", label: "Startkapital", unit: "kr", inputMode: "numeric" },
  { field: "years", label: "Sparetid", unit: "år", inputMode: "numeric" },
  { field: "annualRatePercent", label: "Forventet årlig effektiv avkastning", unit: "prosent", inputMode: "decimal" },
];

const labelFont = { fontFamily: "'Inter', sans-serif" };
const statLabel = "text-[11px] font-bold uppercase tracking-widest text-muted-foreground";

function summaryText(values: SavingsGoalInput, result: SavingsGoalResult): string {
  return [
    "Sparemål-beregning (Marketrends.no)",
    `Sparemål: ${formatKr(values.targetAmount)}`,
    `Startkapital: ${formatKr(values.initialCapital)}`,
    `Sparetid: ${formatInteger(values.years)} år`,
    `Forventet årlig effektiv avkastning: ${formatDecimal(values.annualRatePercent)} %`,
    result.alreadyAchieved
      ? "Nødvendig månedlig sparing: 0 kr (startkapitalen når målet alene)"
      : `Nødvendig månedlig sparing: ${formatKr(result.requiredMonthly)}`,
    `Sum innskudd: ${formatKr(result.projection.totalContributions)}`,
    `Forventet avkastning: ${formatKr(result.projection.totalGrowth)}`,
    `Verdi ved slutten av sparetiden: ${formatKr(result.projection.finalValue)}`,
    "Forutsetninger: innskudd ved slutten av hver måned, lik avkastning hvert år, månedsbeløpet rundet opp til hele kroner, ingen skatt, gebyrer eller inflasjon.",
    "https://marketrends.no/tools/sparekalkulator",
  ].join("\n").replace(/\u00a0/g, " ");
}

export function SavingsGoalCalculator() {
  const [raw, setRaw] = useState<SavingsGoalRawInput>(DEFAULTS);
  const checked = validateSavingsGoalInput(raw);
  const result = checked.ok ? calculateSavingsGoal(checked.values) : null;
  const errors = checked.ok ? {} : checked.errors;

  const copy = async () => {
    if (!checked.ok || !result) return;
    try {
      await navigator.clipboard.writeText(summaryText(checked.values, result));
      toast.success("Beregningen er kopiert");
    } catch {
      toast.error("Kunne ikke kopiere. Marker teksten og kopier manuelt.");
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <form className="lg:col-span-4 space-y-5" noValidate onSubmit={(e) => e.preventDefault()}>
        <p className="text-sm text-muted-foreground">Tallene som står inne er et eksempel. Bytt dem ut med dine egne.</p>
        {FIELDS.map(({ field, label, unit, inputMode }) => {
          const error = errors[field];
          return (
            <div key={field}>
              <Label htmlFor={`sg-${field}`} className="mb-1.5 block">{label} <span className="font-normal text-muted-foreground">({unit})</span></Label>
              <Input
                id={`sg-${field}`} name={field} type="text" inputMode={inputMode} autoComplete="off"
                value={raw[field]} onChange={(e) => setRaw((prev) => ({ ...prev, [field]: e.target.value }))}
                aria-invalid={error ? true : undefined} aria-describedby={error ? `sg-${field}-error` : undefined}
                className={error ? "border-destructive" : undefined}
              />
              {error && <p id={`sg-${field}-error`} className="mt-1.5 text-sm text-destructive">{error}</p>}
            </div>
          );
        })}
      </form>

      <div className="lg:col-span-8" aria-live="polite">
        {result && checked.ok ? (
          <div className="space-y-8">
            <dl className="grid gap-6 sm:grid-cols-3">
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Må spares per måned</dt>
                <dd className="mt-1 text-3xl font-bold text-destructive" data-testid="sg-monthly">{formatKr(result.requiredMonthly)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Sum innskudd</dt>
                <dd className="mt-1 text-3xl font-bold" data-testid="sg-contributions">{formatKr(result.projection.totalContributions)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Forventet avkastning</dt>
                <dd className="mt-1 text-3xl font-bold" data-testid="sg-growth">{formatKr(result.projection.totalGrowth)}</dd>
              </div>
            </dl>

            <p className="max-w-[70ch] text-[17px] leading-[1.7]" data-testid="sg-summary">
              {result.alreadyAchieved ? (
                <>
                  Du trenger ikke å spare mer for å nå målet. Med {formatDecimal(checked.values.annualRatePercent)} % årlig avkastning
                  vokser startkapitalen på {formatKr(checked.values.initialCapital)} til {formatKr(result.projection.finalValue)} på {formatInteger(checked.values.years)} år,
                  og sparemålet er {formatKr(checked.values.targetAmount)}.
                </>
              ) : (
                <>
                  For å nå {formatKr(checked.values.targetAmount)} på {formatInteger(checked.values.years)} år
                  med {formatKr(checked.values.initialCapital)} i startkapital og {formatDecimal(checked.values.annualRatePercent)} % årlig avkastning
                  må du spare {formatKr(result.requiredMonthly)} i måneden. Beløpet er rundet opp til hele kroner, og verdien blir
                  da {formatKr(result.projection.finalValue)}. Av dette er {formatKr(result.projection.totalContributions)} egne innskudd
                  og {formatKr(result.projection.totalGrowth)} avkastning.
                </>
              )}
            </p>

            <Button type="button" variant="outline" onClick={copy}>Kopier beregning</Button>

            <GrowthChart result={result.projection} />
            <YearTable result={result.projection} />
          </div>
        ) : (
          <p className="border-t-2 border-foreground pt-3 text-muted-foreground">Rett opp feltene som er markert, så vises beregningen her.</p>
        )}
      </div>
    </div>
  );
}

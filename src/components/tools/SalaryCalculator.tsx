import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SALARY_PERIODS, calculateSalary, validateSalaryInput,
  type SalaryInput, type SalaryNumberField, type SalaryPeriod, type SalaryRawInput, type SalaryResult,
} from "@/lib/tools/salary";
import { formatDecimal, formatKr } from "@/lib/tools/formatNumber";

const DEFAULTS: SalaryRawInput = {
  amount: "600000", period: "year", weeklyHours: "37,5", weeksOff: "5", holidayPayBasis: "", holidayPayRatePercent: "10,2",
};

const PERIOD_LABELS: Record<SalaryPeriod, string> = { hour: "Timelønn", week: "Ukelønn", month: "Månedslønn", year: "Årslønn" };

const FIELDS: { field: SalaryNumberField; label: string; unit: string; inputMode: "numeric" | "decimal"; help?: string }[] = [
  { field: "weeklyHours", label: "Avtalt arbeidstid", unit: "timer per uke", inputMode: "decimal" },
  { field: "weeksOff", label: "Ferie og annen fri", unit: "uker per år", inputMode: "decimal", help: "Brukes bare til å anslå faktisk arbeidede timer." },
  { field: "holidayPayBasis", label: "Feriepengegrunnlag", unit: "kr, valgfritt", inputMode: "numeric", help: "Lønn opptjent året før. La feltet stå tomt hvis du ikke vil regne feriepenger." },
  { field: "holidayPayRatePercent", label: "Feriepengesats", unit: "prosent", inputMode: "decimal" },
];

const labelFont = { fontFamily: "'Inter', sans-serif" };
const statLabel = "text-[11px] font-bold uppercase tracking-widest text-muted-foreground";
const kr2 = (value: number) => `${formatDecimal(value)}\u00a0kr`;

function summaryText(values: SalaryInput, result: SalaryResult): string {
  return [
    "Lønnsomregning, brutto (Marketrends.no)",
    `Utgangspunkt: ${PERIOD_LABELS[values.period].toLowerCase()} ${kr2(values.amount)}`,
    `Avtalt arbeidstid: ${formatDecimal(values.weeklyHours)} timer per uke (${formatDecimal(result.contractualAnnualHours)} timer per år)`,
    `Timelønn: ${kr2(result.hourly)}`,
    `Ukelønn: ${formatKr(result.weekly)}`,
    `Månedslønn: ${formatKr(result.monthly)}`,
    `Årslønn: ${formatKr(result.annual)}`,
    ...result.overtime.map((o) => `Overtidstimelønn med ${o.supplementPercent} % tillegg: ${kr2(o.hourlyRate)}`),
    ...(result.holidayPay === null || values.holidayPayBasis === null ? [] : [
      `Feriepenger: ${formatKr(result.holidayPay)} (${formatDecimal(values.holidayPayRatePercent)} % av ${formatKr(values.holidayPayBasis)})`,
    ]),
    "Forutsetninger: brutto beløp før skatt, 52 uker og 12 måneder per år, feriepenger er ikke lagt til årslønnen.",
    "https://marketrends.no/tools/lonnskalkulator",
  ].join("\n").replace(/\u00a0/g, " ");
}

export function SalaryCalculator() {
  const [raw, setRaw] = useState<SalaryRawInput>(DEFAULTS);
  const checked = validateSalaryInput(raw);
  const result = checked.ok ? calculateSalary(checked.values) : null;
  const errors = checked.ok ? {} : checked.errors;
  const amountError = errors.amount;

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
        <p className="text-sm text-muted-foreground">Tallene som står inne er et eksempel. Bytt dem ut med dine egne. Alle beløp er brutto.</p>
        <div>
          <Label htmlFor="sal-period" className="mb-1.5 block">Jeg kjenner</Label>
          <select
            id="sal-period" name="period" value={raw.period}
            onChange={(e) => setRaw((prev) => ({ ...prev, period: e.target.value as SalaryPeriod }))}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {SALARY_PERIODS.map((period) => <option key={period} value={period}>{PERIOD_LABELS[period]}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="sal-amount" className="mb-1.5 block">Beløp <span className="font-normal text-muted-foreground">(kr brutto)</span></Label>
          <Input
            id="sal-amount" name="amount" type="text" inputMode="decimal" autoComplete="off"
            value={raw.amount} onChange={(e) => setRaw((prev) => ({ ...prev, amount: e.target.value }))}
            aria-invalid={amountError ? true : undefined} aria-describedby={amountError ? "sal-amount-error" : undefined}
            className={amountError ? "border-destructive" : undefined}
          />
          {amountError && <p id="sal-amount-error" className="mt-1.5 text-sm text-destructive">{amountError}</p>}
        </div>
        {FIELDS.map(({ field, label, unit, inputMode, help }) => {
          const error = errors[field];
          const describedBy = [help ? `sal-${field}-help` : "", error ? `sal-${field}-error` : ""].filter(Boolean).join(" ");
          return (
            <div key={field}>
              <Label htmlFor={`sal-${field}`} className="mb-1.5 block">{label} <span className="font-normal text-muted-foreground">({unit})</span></Label>
              <Input
                id={`sal-${field}`} name={field} type="text" inputMode={inputMode} autoComplete="off"
                value={raw[field]} onChange={(e) => setRaw((prev) => ({ ...prev, [field]: e.target.value }))}
                aria-invalid={error ? true : undefined} aria-describedby={describedBy || undefined}
                className={error ? "border-destructive" : undefined}
              />
              {help && <p id={`sal-${field}-help`} className="mt-1.5 text-sm text-muted-foreground">{help}</p>}
              {error && <p id={`sal-${field}-error`} className="mt-1.5 text-sm text-destructive">{error}</p>}
            </div>
          );
        })}
      </form>

      <div className="lg:col-span-8" aria-live="polite">
        {result && checked.ok ? (
          <div className="space-y-8">
            <dl className="grid gap-6 grid-cols-2 lg:grid-cols-4">
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Timelønn</dt>
                <dd className="mt-1 text-2xl font-bold" data-testid="sal-hourly">{kr2(result.hourly)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Ukelønn</dt>
                <dd className="mt-1 text-2xl font-bold" data-testid="sal-weekly">{formatKr(result.weekly)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Månedslønn</dt>
                <dd className="mt-1 text-2xl font-bold" data-testid="sal-monthly">{formatKr(result.monthly)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className={statLabel} style={labelFont}>Årslønn</dt>
                <dd className="mt-1 text-2xl font-bold" data-testid="sal-annual">{formatKr(result.annual)}</dd>
              </div>
            </dl>

            <p className="max-w-[70ch] text-[17px] leading-[1.7]">
              Alle beløp er brutto, før skatt. Omregningen bruker {formatDecimal(checked.values.weeklyHours)} timer per uke, 52 uker og 12 måneder per år.
              Feriepenger er ikke lagt til årslønnen.
            </p>

            <Button type="button" variant="outline" onClick={copy}>Kopier beregning</Button>

            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className={`mb-2 text-left ${statLabel}`} style={labelFont}>Timer per år</caption>
                <tbody>
                  <tr className="border-y border-border">
                    <th scope="row" className="py-2 pr-4 text-left font-normal">Avtalte timer per år ({formatDecimal(checked.values.weeklyHours)} timer × 52 uker)</th>
                    <td className="py-2 text-right font-semibold" data-testid="sal-contract-hours">{formatDecimal(result.contractualAnnualHours)}</td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-2 pr-4 text-left font-normal">Faktisk arbeidede timer, uten {formatDecimal(checked.values.weeksOff)} uker ferie og fri</th>
                    <td className="py-2 text-right font-semibold" data-testid="sal-actual-hours">{formatDecimal(result.actualAnnualHours)}</td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-2 pr-4 text-left font-normal">Årslønn per faktisk arbeidet time</th>
                    <td className="py-2 text-right font-semibold">{kr2(result.annualPerActualHour)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className={`mb-2 text-left ${statLabel}`} style={labelFont}>Overtid per time</caption>
                <thead>
                  <tr className="border-b-2 border-foreground text-left">
                    <th scope="col" className="py-2 pr-4 font-semibold">Tillegg</th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">Tillegg per time</th>
                    <th scope="col" className="py-2 text-right font-semibold">Timelønn med tillegg</th>
                  </tr>
                </thead>
                <tbody>
                  {result.overtime.map((o) => (
                    <tr key={o.supplementPercent} className="border-b border-border">
                      <th scope="row" className="py-2 pr-4 text-left font-normal">
                        {o.supplementPercent} %{o.supplementPercent === 40 ? " (lovens minstesats)" : " (kan følge av avtale)"}
                      </th>
                      <td className="py-2 pr-4 text-right">{kr2(o.supplementPerHour)}</td>
                      <td className="py-2 text-right font-semibold" data-testid={`sal-overtime-${o.supplementPercent}`}>{kr2(o.hourlyRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t-2 border-foreground pt-3">
              <h2 className={statLabel} style={labelFont}>Feriepenger</h2>
              {result.holidayPay !== null && checked.values.holidayPayBasis !== null ? (
                <p className="mt-2 max-w-[70ch] text-[17px] leading-[1.7]" data-testid="sal-holiday">
                  {formatDecimal(checked.values.holidayPayRatePercent)} % av et feriepengegrunnlag på {formatKr(checked.values.holidayPayBasis)} gir{" "}
                  <strong>{formatKr(result.holidayPay)}</strong> i feriepenger. Beløpet er regnet for seg og er ikke lagt til årslønnen over.
                </p>
              ) : (
                <p className="mt-2 max-w-[70ch] text-[17px] leading-[1.7] text-muted-foreground" data-testid="sal-holiday">
                  Ikke beregnet. Fyll inn feriepengegrunnlaget hvis du vil se feriepengene.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="border-t-2 border-foreground pt-3 text-muted-foreground">Rett opp feltene som er markert, så vises beregningen her.</p>
        )}
      </div>
    </div>
  );
}

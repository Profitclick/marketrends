import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculateCompoundInterest, validateCompoundInput,
  type CompoundField, type CompoundInput, type CompoundRawInput, type CompoundResult,
} from "@/lib/tools/compoundInterest";
import { formatDecimal, formatInteger, formatKr } from "@/lib/tools/formatNumber";

const DEFAULTS: CompoundRawInput = { initialCapital: "100000", monthlyContribution: "2000", annualRatePercent: "7", years: "20" };

const FIELDS: { field: CompoundField; label: string; unit: string; inputMode: "numeric" | "decimal" }[] = [
  { field: "initialCapital", label: "Startkapital", unit: "kr", inputMode: "numeric" },
  { field: "monthlyContribution", label: "Månedlig innskudd", unit: "kr per måned", inputMode: "numeric" },
  { field: "annualRatePercent", label: "Årlig effektiv avkastning", unit: "prosent", inputMode: "decimal" },
  { field: "years", label: "Spareperiode", unit: "år", inputMode: "numeric" },
];

const labelFont = { fontFamily: "'Inter', sans-serif" };

function summaryText(values: CompoundInput, result: CompoundResult): string {
  return [
    "Renters rente-beregning (Marketrends.no)",
    `Startkapital: ${formatKr(values.initialCapital)}`,
    `Månedlig innskudd: ${formatKr(values.monthlyContribution)}`,
    `Årlig effektiv avkastning: ${formatDecimal(values.annualRatePercent)} %`,
    `Spareperiode: ${formatInteger(values.years)} år`,
    `Sluttverdi: ${formatKr(result.finalValue)}`,
    `Sum innskudd: ${formatKr(result.totalContributions)}`,
    `Avkastning (renters rente): ${formatKr(result.totalGrowth)}`,
    "Forutsetninger: innskudd ved slutten av hver måned, lik avkastning hvert år, ingen skatt, gebyrer eller inflasjon.",
    "https://marketrends.no/tools/renters-rente-kalkulator",
  ].join("\n").replace(/\u00a0/g, " ");
}

function GrowthChart({ result }: { result: CompoundResult }) {
  const W = 640, H = 220, padBottom = 26, padTop = 6;
  const n = result.yearly.length;
  const max = Math.max(result.finalValue, 1);
  const slot = W / n;
  const barWidth = Math.max(slot * 0.7, 1);
  const scale = (v: number) => (v / max) * (H - padBottom - padTop);
  const step = n <= 12 ? 1 : n <= 30 ? 5 : 10;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={`Stolpediagram: verdien vokser fra ${formatKr(result.yearly[0]?.value ?? 0)} etter år 1 til ${formatKr(result.finalValue)} etter år ${n}. Tallene står i tabellen under.`}>
        <line x1="0" y1={H - padBottom} x2={W} y2={H - padBottom} className="stroke-border" strokeWidth="1" />
        {result.yearly.map((y, i) => {
          const x = i * slot + (slot - barWidth) / 2;
          const hc = scale(y.contributions);
          const hg = scale(Math.max(y.growth, 0));
          const base = H - padBottom;
          return (
            <g key={y.year}>
              <rect x={x} y={base - hc} width={barWidth} height={hc} className="fill-foreground" />
              <rect x={x} y={base - hc - hg} width={barWidth} height={hg} className="fill-destructive" />
              {(y.year === 1 || y.year === n || y.year % step === 0) && (
                <text x={x + barWidth / 2} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[20px] sm:text-[11px]" style={labelFont}>{y.year}</text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground" style={labelFont}>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-3 bg-foreground" />Innskudd</span>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-3 bg-destructive" />Avkastning</span>
        <span>Vannrett akse: år</span>
      </figcaption>
    </figure>
  );
}

export function CompoundInterestCalculator() {
  const [raw, setRaw] = useState<CompoundRawInput>(DEFAULTS);
  const checked = validateCompoundInput(raw);
  const result = checked.ok ? calculateCompoundInterest(checked.values) : null;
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
              <Label htmlFor={`ci-${field}`} className="mb-1.5 block">{label} <span className="font-normal text-muted-foreground">({unit})</span></Label>
              <Input
                id={`ci-${field}`} name={field} type="text" inputMode={inputMode} autoComplete="off"
                value={raw[field]} onChange={(e) => setRaw((prev) => ({ ...prev, [field]: e.target.value }))}
                aria-invalid={error ? true : undefined} aria-describedby={error ? `ci-${field}-error` : undefined}
                className={error ? "border-destructive" : undefined}
              />
              {error && <p id={`ci-${field}-error`} className="mt-1.5 text-sm text-destructive">{error}</p>}
            </div>
          );
        })}
      </form>

      <div className="lg:col-span-8" aria-live="polite">
        {result && checked.ok ? (
          <div className="space-y-8">
            <dl className="grid gap-6 sm:grid-cols-3">
              <div className="border-t-2 border-foreground pt-3">
                <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground" style={labelFont}>Sluttverdi</dt>
                <dd className="mt-1 text-3xl font-bold" data-testid="ci-final">{formatKr(result.finalValue)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground" style={labelFont}>Sum innskudd</dt>
                <dd className="mt-1 text-3xl font-bold" data-testid="ci-contributions">{formatKr(result.totalContributions)}</dd>
              </div>
              <div className="border-t-2 border-foreground pt-3">
                <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground" style={labelFont}>Avkastning</dt>
                <dd className="mt-1 text-3xl font-bold text-destructive" data-testid="ci-growth">{formatKr(result.totalGrowth)}</dd>
              </div>
            </dl>

            <p className="max-w-[70ch] text-[17px] leading-[1.7]">
              Med {formatKr(checked.values.initialCapital)} i startkapital, {formatKr(checked.values.monthlyContribution)} i måneden
              og {formatDecimal(checked.values.annualRatePercent)} % årlig avkastning i {formatInteger(checked.values.years)} år
              blir beløpet {formatKr(result.finalValue)}. Av dette er {formatKr(result.totalContributions)} egne innskudd
              og {formatKr(result.totalGrowth)} avkastning.
            </p>

            <Button type="button" variant="outline" onClick={copy}>Kopier beregning</Button>

            <GrowthChart result={result} />

            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className="mb-2 text-left text-[11px] font-bold uppercase tracking-widest text-muted-foreground" style={labelFont}>Utvikling år for år</caption>
                <thead>
                  <tr className="border-b-2 border-foreground text-left">
                    <th scope="col" className="py-2 pr-4 font-semibold">År</th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">Sum innskudd</th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">Avkastning</th>
                    <th scope="col" className="py-2 text-right font-semibold">Verdi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.yearly.map((y) => (
                    <tr key={y.year} className="border-b border-border">
                      <th scope="row" className="py-2 pr-4 text-left font-normal">{y.year}</th>
                      <td className="py-2 pr-4 text-right">{formatKr(y.contributions)}</td>
                      <td className="py-2 pr-4 text-right">{formatKr(y.growth)}</td>
                      <td className="py-2 text-right font-semibold">{formatKr(y.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="border-t-2 border-foreground pt-3 text-muted-foreground">Rett opp feltene som er markert, så vises beregningen her.</p>
        )}
      </div>
    </div>
  );
}

// Fast norsk tallformat uten Intl, slik at tjener og nettleser alltid skriver likt.
const NBSP = "\u00a0";

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

export function formatInteger(value: number): string {
  const rounded = Math.round(value);
  return `${rounded < 0 ? "−" : ""}${group(String(Math.abs(rounded)))}`;
}

export function formatKr(value: number): string {
  return `${formatInteger(value)}${NBSP}kr`;
}

/** Inntil to desimaler, komma som desimaltegn, uten etterfølgende nuller. */
export function formatDecimal(value: number): string {
  const [whole = "0", fraction = ""] = (Math.round(value * 100) / 100).toFixed(2).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${group(whole)},${trimmed}` : group(whole);
}

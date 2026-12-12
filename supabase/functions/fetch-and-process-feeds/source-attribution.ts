// The source credit is written by code from the verified source URL, never by the model.
// The licence part comes only from the registry entry of the verified source (creditLicence);
// a source without one gets the plain credit.
export function withSourceAttribution(
  content: string,
  sourceName: string,
  sourceUrl: string,
  creditLicence?: { label: string; url: string },
): string {
  const body = content.split("\n").filter((line) => !/^\s*(?:\*\*)?kilder?\s*:/i.test(line)).join("\n").trimEnd();
  const credit = `Kilde: ${sourceName} (${sourceUrl})`;
  if (!creditLicence) return `${body}\n\n${credit}`;
  return `${body}\n\n${credit}. Lisens: ${creditLicence.label} (${creditLicence.url}). Bearbeidet og redaksjonelt oppsummert av Marketrends.no.`;
}

// The source credit is written by code from the verified source URL, never by the model.
export function withSourceAttribution(content: string, sourceName: string, sourceUrl: string): string {
  const body = content.split("\n").filter((line) => !/^\s*(?:\*\*)?kilder?\s*:/i.test(line)).join("\n").trimEnd();
  return `${body}\n\nKilde: ${sourceName} (${sourceUrl})`;
}

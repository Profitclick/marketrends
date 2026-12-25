// One place that separates operative opportunities from imported keyword research.
// Research rows are provider estimates for observation only: they must never be
// ranked among, or read as, the engine's own opportunities.

export const OPERATIONAL_SOURCES = ["topics", "entities"] as const;
export const RESEARCH_SOURCE = "keyword_import";
export const RESEARCH_STATUS = "research";
/** International discovery signals: research only, never operative and never dispatched. */
export const DISCOVERY_SOURCE = "content_discovery";

type SourceRow = { source: string | null; status?: string | null };

export const isOperational = (row: SourceRow): boolean =>
  (OPERATIONAL_SOURCES as readonly string[]).includes(row.source ?? "");

export const isResearch = (row: SourceRow): boolean =>
  (row.source === RESEARCH_SOURCE || row.source === DISCOVERY_SOURCE) && row.status === RESEARCH_STATUS;

export interface ResearchRow extends SourceRow {
  id: string;
  keyword: string | null;
  category: string | null;
  metadata: unknown;
}

export interface ResearchView {
  id: string;
  keyword: string;
  category: string | null;
  vertical: string | null;
  verticalConfirmed: boolean;
  existingPage: string | null;
  /** Semrush estimates; null means unknown, never 0. */
  volume: number | null;
  kd: number | null;
  cpc: number | null;
  cpcCurrency: string | null;
  /** Abency estimate, kept apart from Semrush. */
  abencyVolume: number | null;
  /** Fields whose provider value is 0 and has not been validated. */
  unvalidatedZeros: string[];
  retrieved: string | null;
}

const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function toResearchView(row: ResearchRow): ResearchView {
  const meta = record(row.metadata);
  const signals = Array.isArray(meta["external_signals"]) ? meta["external_signals"].map(record) : [];
  const semrush = signals.find((s) => s["provider"] === "semrush") ?? {};
  const abency = signals.find((s) => s["provider"] === "abency") ?? {};
  const mapping = record(meta["mapping"]);
  const confirmed = str(mapping["confirmed_vertical"]);
  const zeros = Array.isArray(semrush["zero_unvalidated"])
    ? semrush["zero_unvalidated"].filter((z): z is string => typeof z === "string")
    : [];
  return {
    id: row.id,
    keyword: row.keyword ?? "",
    category: row.category,
    vertical: confirmed ?? str(mapping["vertical_hint"]),
    verticalConfirmed: confirmed !== null,
    existingPage: str(mapping["existing_page"]),
    volume: num(semrush["volume"]),
    kd: num(semrush["kd"]),
    cpc: num(semrush["cpc"]),
    cpcCurrency: str(semrush["cpc_currency"]),
    abencyVolume: num(abency["volume"]),
    unvalidatedZeros: zeros,
    retrieved: str(semrush["retrieved_date"]),
  };
}

/** Largest estimated volume first; unknown volume last; ties by keyword. */
export function sortResearch(rows: ResearchView[]): ResearchView[] {
  return [...rows].sort((a, b) => {
    if (a.volume === null && b.volume === null) return a.keyword.localeCompare(b.keyword, "nb");
    if (a.volume === null) return 1;
    if (b.volume === null) return -1;
    return b.volume - a.volume || a.keyword.localeCompare(b.keyword, "nb");
  });
}

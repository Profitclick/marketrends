// Fail-closed helpers for database reads and writes in edge functions.
// A failed query must stop processing; it is never treated as "no rows".

export type QueryResult<T> = { data: T | null; error: { message: string } | null };

export class QueryFailed extends Error {
  constructor(public label: string, message: string) {
    super(`${label}: ${message}`);
    this.name = "QueryFailed";
  }
}

/** Unwraps a query result, throwing when the query failed. */
export function must<T>(res: QueryResult<T>, label: string): T {
  if (res.error) throw new QueryFailed(label, res.error.message);
  if (res.data === null) throw new QueryFailed(label, "no data returned");
  return res.data;
}

/** For writes that return no rows. */
export function mustOk(res: { error: { message: string } | null }, label: string): void {
  if (res.error) throw new QueryFailed(label, res.error.message);
}

/**
 * Reads a whole table in bounded pages. Throws on any failed page and when the
 * page cap is reached with more rows left, so callers never work on a partial
 * archive believing it is complete.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<QueryResult<T[]>>,
  label: string,
  pageSize = 1000,
  maxPages = 25,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const rows = must(await fetchPage(from, from + pageSize - 1), `${label} page ${page + 1}`);
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
  throw new QueryFailed(label, `more than ${pageSize * maxPages} rows; raise the page cap deliberately`);
}

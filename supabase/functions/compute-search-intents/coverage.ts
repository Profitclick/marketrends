// Pure coverage and duplicate detection for the search-intent backlog. No I/O.
// Works on the complete archive index the caller builds once per run.

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[æå]/g, "a").replace(/ø/g, "o")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

export const tokens = (s: string) => new Set(slugify(s).split("-").filter((t) => t.length > 2));

export const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
};

/** Statuses a recompute must never touch: work is published, running, queued or needs a human. */
export const RECOMPUTABLE_STATUSES = new Set(["pending", "skipped"]);
export const isProtected = (status: string) => !RECOMPUTABLE_STATUSES.has(status);

export type EvergreenRef = { type: "knowledge" | "guide" | "comparison"; slug: string; title: string };
export type IntentRef = { target_slug: string | null; keyword: string; content_status: string };

export type CoverageIndex = {
  articleTokens: Set<string>[];
  /** token -> indexes into articleTokens, so a keyword is only compared with titles sharing a token */
  byToken: Map<string, number[]>;
  evergreenBySlug: Map<string, EvergreenRef>;
  evergreenByTitle: Map<string, EvergreenRef>;
  intentBySlug: Map<string, IntentRef>;
  intentByKeyword: Map<string, IntentRef>;
  articleCount: number;
};

export function buildCoverageIndex(input: {
  articleTitles: string[]; evergreen: EvergreenRef[]; intents: IntentRef[];
}): CoverageIndex {
  const articleTokens: Set<string>[] = [];
  const byToken = new Map<string, number[]>();
  input.articleTitles.forEach((title, i) => {
    const set = tokens(title);
    articleTokens.push(set);
    for (const t of set) {
      const list = byToken.get(t);
      if (list) list.push(i); else byToken.set(t, [i]);
    }
  });
  const evergreenBySlug = new Map<string, EvergreenRef>();
  const evergreenByTitle = new Map<string, EvergreenRef>();
  for (const e of input.evergreen) {
    evergreenBySlug.set(e.slug, e);
    const n = slugify(e.title);
    if (n && !evergreenByTitle.has(n)) evergreenByTitle.set(n, e);
  }
  const intentBySlug = new Map<string, IntentRef>();
  const intentByKeyword = new Map<string, IntentRef>();
  for (const i of input.intents) {
    if (i.target_slug) intentBySlug.set(i.target_slug, i);
    const n = slugify(i.keyword);
    // only intents that are live or in flight can make another one a duplicate
    if (n && isProtected(i.content_status) && !intentByKeyword.has(n)) intentByKeyword.set(n, i);
  }
  return { articleTokens, byToken, evergreenBySlug, evergreenByTitle, intentBySlug, intentByKeyword, articleCount: input.articleTitles.length };
}

export type Coverage = { coverage: number; duplicate?: string; best_article_match: number };

/**
 * Coverage of one candidate against the whole archive.
 * - an evergreen page or live intent at the same URL slug, or with the same
 *   normalized title/keyword, is a duplicate (competing URL or competing intent)
 * - an article title that is near-identical is a duplicate
 * - otherwise coverage follows the closest article title
 */
export function coverageFor(keyword: string, targetSlug: string, idx: CoverageIndex): Coverage {
  const kwSlug = slugify(keyword);

  for (const slug of new Set([targetSlug, kwSlug])) {
    const ev = idx.evergreenBySlug.get(slug);
    if (ev) return { coverage: 100, duplicate: `${ev.type}:${ev.slug}`, best_article_match: 0 };
  }
  const evTitle = idx.evergreenByTitle.get(kwSlug);
  if (evTitle) return { coverage: 100, duplicate: `${evTitle.type}:${evTitle.slug}`, best_article_match: 0 };

  const sameKeyword = idx.intentByKeyword.get(kwSlug);
  if (sameKeyword && sameKeyword.target_slug !== targetSlug) {
    return { coverage: 100, duplicate: `intent:${sameKeyword.target_slug}`, best_article_match: 0 };
  }
  const kwAsSlug = idx.intentBySlug.get(kwSlug);
  if (kwAsSlug && kwSlug !== targetSlug && isProtected(kwAsSlug.content_status)) {
    return { coverage: 100, duplicate: `intent:${kwSlug}`, best_article_match: 0 };
  }

  const kwToks = tokens(keyword);
  const candidates = new Set<number>();
  for (const t of kwToks) for (const i of idx.byToken.get(t) ?? []) candidates.add(i);
  let best = 0;
  for (const i of candidates) {
    const j = jaccard(kwToks, idx.articleTokens[i]!);
    if (j > best) best = j;
  }
  const rounded = Math.round(best * 100) / 100;
  if (best >= 0.85) return { coverage: 95, duplicate: `article:${best.toFixed(2)}`, best_article_match: rounded };
  return { coverage: clamp(best * 80), best_article_match: rounded };
}

/**
 * Splits computed rows into the ones a recompute may write and the ones it must
 * leave alone because the stored intent is published, running, queued or failed.
 */
export function selectWritable<R extends { target_slug: string }>(rows: R[], idx: CoverageIndex) {
  const writable: R[] = [];
  const preserved: { target_slug: string; content_status: string }[] = [];
  for (const r of rows) {
    const stored = idx.intentBySlug.get(r.target_slug);
    if (stored && isProtected(stored.content_status)) {
      preserved.push({ target_slug: r.target_slug, content_status: stored.content_status });
    } else {
      writable.push(r);
    }
  }
  return { writable, preserved };
}

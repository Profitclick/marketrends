// Decides which article goes in which primary homepage section.
// An article appears in at most one of them.

export interface PlanArticle {
  id: string;
  category: string;
  created_at: string;
}

export interface HomepagePlan<A extends PlanArticle> {
  hero: A[];
  headlines: A[];
  /** Chronological stream that continues after the headlines; never empty while articles remain. */
  timeline: A[];
  categories: { name: string; slug: string; articles: A[] }[];
  more: A[];
}

export const HOMEPAGE_CATEGORIES = [
  { name: "Krypto & Trading", slug: "krypto-trading" },
  { name: "Teknologi & AI", slug: "teknologi-ai" },
  { name: "Finans & Marked", slug: "finans-marked" },
  { name: "Gründer & Startups", slug: "grunder-startups" },
  { name: "Penger & Karriere", slug: "penger-karriere" },
  { name: "Trender & Analyse", slug: "trender-analyse" },
  { name: "Guider & Forklart", slug: "guider-forklart" },
] as const;

export const TIMELINE_SIZE = 6;

export function planHomepage<A extends PlanArticle>(articles: A[]): HomepagePlan<A> {
  const shown = new Set<string>();
  const take = (pool: A[], count: number) => {
    const picked = pool.filter((a) => !shown.has(a.id)).slice(0, count);
    picked.forEach((a) => shown.add(a.id));
    return picked;
  };

  const hero = take(articles, 4);
  const headlines = take(articles, 6);
  // Filled by recency alone, so a quiet day shows older stories instead of an empty section.
  const timeline = take(articles, TIMELINE_SIZE);
  const categories = HOMEPAGE_CATEGORIES.map((cat) => ({
    name: cat.name,
    slug: cat.slug,
    // never fill a category with articles from another one
    articles: take(articles.filter((a) => a.category === cat.name), 4),
  })).filter((cat) => cat.articles.length > 0);
  const more = take(articles, 8);

  return { hero, headlines, timeline, categories, more };
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { discoveryLabel, discoveryNote, type RankingBasis } from "@/lib/discoveryLabels";

interface Article {
  id: string;
  slug: string;
  title: string;
  category: string;
  created_at: string;
  rel_count: number;
}

interface Props {
  limit?: number;
  window?: "day" | "week";
}

// Ranks recent articles by how many related-article links point to them.
// This measures how connected a story is, not how many people read it, and the
// heading says so. Measured readership needs its own data source first
// (see MEASURED_READERSHIP_SOURCES).
const BASIS: RankingBasis = "semantic_relations";
const WINDOW_HOURS = { day: 24, week: 24 * 7 } as const;

export const CentralStories = ({ limit = 5, window = "day" }: Props) => {
  const [items, setItems] = useState<Article[]>([]);
  const windowHours = WINDOW_HOURS[window];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const since = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString();
      const { data: recent } = await supabase
        .from("articles")
        .select("id, slug, title, category, created_at, published")
        .eq("published", true)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(80);
      const ids = (recent || []).map((a: any) => a.id);
      if (!ids.length) {
        if (!cancelled) setItems([]);
        return;
      }
      const { data: rels } = await supabase
        .from("article_relations")
        .select("article_id, related_article_id")
        .or(
          `article_id.in.(${ids.join(",")}),related_article_id.in.(${ids.join(",")})`,
        )
        .limit(2000);
      const counts = new Map<string, number>();
      (rels || []).forEach((r: any) => {
        if (ids.includes(r.article_id)) counts.set(r.article_id, (counts.get(r.article_id) || 0) + 1);
        if (ids.includes(r.related_article_id))
          counts.set(r.related_article_id, (counts.get(r.related_article_id) || 0) + 1);
      });
      // Only stories that actually have links qualify; otherwise the list would
      // just be the newest articles under a heading that promises more.
      const ranked = (recent || [])
        .map((a: any) => ({ ...a, rel_count: counts.get(a.id) || 0 }))
        .filter((a: any) => a.rel_count > 0)
        .sort((a: any, b: any) => {
          if (b.rel_count !== a.rel_count) return b.rel_count - a.rel_count;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        })
        .slice(0, limit);
      if (!cancelled) setItems(ranked);
    })();
    return () => {
      cancelled = true;
    };
  }, [limit, windowHours]);

  if (!items.length) return null;

  return (
    <div>
      <div className="mb-4 pb-3 border-b-2 border-foreground flex items-baseline justify-between gap-3">
        <h3
          className="text-xs font-bold uppercase tracking-widest"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {discoveryLabel(BASIS, window)}
        </h3>
        <span
          className="text-[10px] uppercase tracking-wider text-muted-foreground text-right"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {discoveryNote(BASIS)}
        </span>
      </div>
      <ol className="divide-y divide-border">
        {items.map((a, i) => (
          <li key={a.id}>
            <Link to={`/${a.slug}`} className="group flex gap-3 py-3.5 first:pt-0">
              <span
                className="text-xl font-bold text-muted-foreground/25 w-6 shrink-0 leading-none tabular-nums"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <h4 className="text-[13px] font-semibold line-clamp-2 group-hover:underline decoration-1 underline-offset-2 leading-snug">
                  {a.title}
                </h4>
                <span
                  className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1 block"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {a.category}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
};

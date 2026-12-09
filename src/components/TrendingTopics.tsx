import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { discoveryLabel, type RankingBasis } from "@/lib/discoveryLabels";

interface Topic {
  id: string;
  slug: string;
  name: string;
  article_count: number;
}

interface Props {
  limit?: number;
}

// Topics ordered by trending_score, which is built from how often our own
// archive covers them. It is coverage, not reader interest.
const BASIS: RankingBasis = "internal_coverage";

export const TrendingTopics = ({ limit = 10 }: Props) => {
  const [topics, setTopics] = useState<Topic[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("topics")
        .select("id, slug, name, article_count")
        .gte("article_count", 1)
        .order("trending_score", { ascending: false })
        .limit(limit);
      if (cancelled) return;
      setTopics(data || []);
    })();
    return () => { cancelled = true; };
  }, [limit]);

  if (!topics.length) return null;

  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-widest text-foreground mb-4 pb-3 border-b-2 border-foreground" style={{ fontFamily: "'Inter', sans-serif" }}>
        {discoveryLabel(BASIS)}
      </h3>
      <div className="flex flex-wrap gap-2">
        {topics.map((t) => (
          <Link
            key={t.id}
            to={`/topic/${t.slug}`}
            className="group text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 border border-border hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t.name}
            <span className="ml-1.5 text-muted-foreground group-hover:text-background" aria-label={`${t.article_count} saker`}>{t.article_count}</span>
          </Link>
        ))}
      </div>
    </div>
  );
};

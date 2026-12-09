import { Link } from "react-router-dom";
import { TrendingTopics } from "@/components/TrendingTopics";
import { TrendingEntities } from "@/components/TrendingEntities";
import { discoveryLabel } from "@/lib/discoveryLabels";

interface Article {
  id: string;
  title: string;
  slug: string;
  category: string;
  created_at?: string;
}

interface NewsSidebarProps {
  /** Newest articles not already shown elsewhere on the page. */
  articles: Article[];
}

export const NewsSidebar = ({ articles }: NewsSidebarProps) => {
  return (
    <aside className="space-y-10">
      <TrendingTopics limit={10} />

      {articles.length > 0 && (
        <div>
          <h3
            className="text-xs font-bold uppercase tracking-widest text-foreground mb-4 pb-3 border-b-2 border-foreground"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {discoveryLabel("recency")}
          </h3>
          <ul className="divide-y divide-border">
            {articles.map((article) => (
              <li key={article.id}>
                <Link to={`/${article.slug}`} className="group block py-3.5 first:pt-0">
                  <h4 className="text-[13px] font-semibold line-clamp-2 group-hover:underline decoration-1 underline-offset-2 leading-snug">
                    {article.title}
                  </h4>
                  <span
                    className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1 block"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {article.category}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TrendingEntities limit={10} />

      {/* Om redaksjonen */}
      <div className="pt-6 border-t border-border">
        <h3
          className="text-xs font-bold uppercase tracking-widest text-foreground mb-3"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          Om Marketrends.no
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Norges ledende kilde for finans, teknologi, krypto og markedsnyheter.
          Oppdatert døgnet rundt.
        </p>
        <Link
          to="/om-oss"
          className="text-sm text-foreground font-medium hover:underline mt-3 inline-block"
        >
          Les mer om oss →
        </Link>
      </div>
    </aside>
  );
};

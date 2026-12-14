import { Link } from "react-router-dom";
import { formatOsloDate } from "@/lib/osloDate";
import { discoveryLabel, discoveryNote } from "@/lib/discoveryLabels";

interface Article {
  id: string;
  title: string;
  slug: string;
  category: string;
  created_at: string;
}

interface LatestTimelineProps {
  /** Newest first, as planned for the homepage. */
  articles: Article[];
  /** The render clock, so server and browser print the same times. */
  now: number;
}

// A story from today shows its time, an older one its date, so the list never
// presents an old story as fresh.
const stamp = (createdAt: string, now: number) =>
  formatOsloDate(createdAt, "d. MMM yyyy") === formatOsloDate(new Date(now), "d. MMM yyyy")
    ? formatOsloDate(createdAt, "HH:mm")
    : formatOsloDate(createdAt, "d. MMM");

export const LatestTimeline = ({ articles, now }: LatestTimelineProps) => {
  if (articles.length === 0) return null;

  return (
    <section aria-labelledby="latest-timeline-heading">
      <div className="flex items-baseline justify-between mb-4 pb-3 border-b-2 border-foreground">
        <h2
          id="latest-timeline-heading"
          className="text-xs font-bold tracking-widest uppercase"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {discoveryLabel("timeline")}
        </h2>
        <span
          className="text-[10px] uppercase tracking-wider text-muted-foreground"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {discoveryNote("timeline")}
        </span>
      </div>

      <ol className="divide-y divide-border">
        {articles.map((article) => (
          <li key={article.id}>
            <Link
              to={`/${article.slug}`}
              className="group grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-3.5"
            >
              <time
                dateTime={article.created_at}
                className="text-[11px] leading-5 text-muted-foreground tabular-nums whitespace-nowrap"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {stamp(article.created_at, now)}
              </time>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-snug line-clamp-3 group-hover:underline decoration-1 underline-offset-2">
                  {article.title}
                </span>
                <span
                  className="mt-1 block text-[10px] text-muted-foreground uppercase tracking-wider"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {article.category}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
};

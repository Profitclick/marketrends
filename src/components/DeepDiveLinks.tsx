import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CLUSTERS } from "@/config/clusters";

interface PageLink {
  slug: string;
  title: string;
}

const headingClass = "text-xs font-bold uppercase tracking-widest mb-4 pb-3 border-b border-border";
const linkClass =
  "block py-2 text-[15px] font-semibold leading-snug hover:underline decoration-1 underline-offset-2";
const inter = { fontFamily: "'Inter', sans-serif" };

// Closing homepage section: the durable parts of the site, after the news.
export const DeepDiveLinks = () => {
  const [guides, setGuides] = useState<PageLink[]>([]);
  const [comparisons, setComparisons] = useState<PageLink[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [g, c] = await Promise.all([
        supabase.from("guides").select("slug, title").eq("published", true).order("updated_at", { ascending: false }).limit(5),
        supabase.from("comparison_pages").select("slug, title").eq("published", true).order("updated_at", { ascending: false }).limit(5),
      ]);
      if (cancelled) return;
      setGuides((g.data as PageLink[] | null) ?? []);
      setComparisons((c.data as PageLink[] | null) ?? []);
    })();
    return () => { cancelled = true; };
  }, []);

  const verticals = CLUSTERS.filter((c) => c.vertical);

  return (
    <section aria-labelledby="deep-dive-heading" className="mt-14 md:mt-20 pt-8 border-t-2 border-foreground">
      <h2 id="deep-dive-heading" className="font-serif text-2xl md:text-3xl font-bold mb-8">
        Fordypning
      </h2>
      <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
        <nav aria-label="Temasider">
          <h3 className={headingClass} style={inter}>Temasider</h3>
          <ul>
            {verticals.map((c) => (
              <li key={c.slug}>
                <Link to={c.vertical!} className={linkClass}>{c.name}</Link>
              </li>
            ))}
          </ul>
        </nav>

        {guides.length > 0 && (
          <nav aria-label="Guider">
            <h3 className={headingClass} style={inter}>Guider</h3>
            <ul>
              {guides.map((g) => (
                <li key={g.slug}>
                  <Link to={`/guide/${g.slug}`} className={linkClass}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {comparisons.length > 0 && (
          <nav aria-label="Sammenligninger">
            <h3 className={headingClass} style={inter}>Sammenligninger</h3>
            <ul>
              {comparisons.map((c) => (
                <li key={c.slug}>
                  <Link to={`/compare/${c.slug}`} className={linkClass}>{c.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <nav aria-label="Akademi og verktøy">
          <h3 className={headingClass} style={inter}>Akademi og verktøy</h3>
          <ul>
            <li><Link to="/academy" className={linkClass}>Akademi</Link></li>
            <li><Link to="/tools" className={linkClass}>Verktøy</Link></li>
            <li><Link to="/ressurser" className={linkClass}>Ressurser</Link></li>
          </ul>
        </nav>
      </div>
    </section>
  );
};

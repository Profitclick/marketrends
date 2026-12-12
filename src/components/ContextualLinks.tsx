import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  sourceType: "article" | "topic" | "entity" | "guide" | "knowledge" | "comparison" | "cluster" | "intent";
  sourceSlug: string;
  title?: string;
  limit?: number;
}

const TARGET_BASE: Record<string, string> = {
  article: "/",
  topic: "/topic/",
  entity: "/entity/",
  guide: "/guide/",
  knowledge: "/knowledge/",
  comparison: "/compare/",
  cluster: "/",
  intent: "/intent/",
};

const TARGET_LABEL: Record<string, string> = {
  article: "Les også",
  topic: "Relaterte tema",
  entity: "Relaterte selskaper",
  guide: "Guider",
  knowledge: "Forklart",
  comparison: "Sammenlign",
  cluster: "Tema-hub",
  intent: "Søkeintent",
};

export const ContextualLinks = ({ sourceType, sourceSlug, title, limit = 8 }: Props) => {
  const [links, setLinks] = useState<any[]>([]);

  useEffect(() => {
    if (!sourceSlug) return;
    (async () => {
      const { data } = await (supabase as any)
        .from("internal_links")
        .select("target_type, target_slug, anchor, relevance_score")
        .eq("source_type", sourceType)
        .eq("source_slug", sourceSlug)
        .order("relevance_score", { ascending: false })
        .limit(limit);
      setLinks(data || []);
    })();
  }, [sourceType, sourceSlug, limit]);

  // Only link to route families that exist, with a well-formed slug and a readable anchor.
  const valid = links.filter(
    (l) =>
      typeof l.target_type === "string" &&
      l.target_type in TARGET_BASE &&
      typeof l.target_slug === "string" &&
      /^[a-z0-9][a-z0-9-]*$/.test(l.target_slug),
  );
  if (!valid.length) return null;

  const grouped = valid.reduce<Record<string, any[]>>((acc, l) => {
    (acc[l.target_type] ||= []).push(l);
    return acc;
  }, {});

  return (
    <aside className="border-t border-border pt-6 mt-10" aria-label={title || "Relaterte sider"}>
      {title && <h2 className="font-serif text-xl mb-4">{title}</h2>}
      <div className="grid sm:grid-cols-2 gap-6">
        {Object.entries(grouped).map(([type, items]) => (
          <div key={type}>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
              {TARGET_LABEL[type] || type}
            </h3>
            <ul className="space-y-1.5">
              {items.slice(0, 5).map((l) => (
                <li key={`${type}-${l.target_slug}`}>
                  <Link
                    to={`${TARGET_BASE[type] || "/"}${l.target_slug}`}
                    className="inline-block py-1 text-sm text-link underline-offset-2 hover:underline"
                  >
                    {l.anchor || l.target_slug.replace(/-/g, " ")}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </aside>
  );
};

export default ContextualLinks;

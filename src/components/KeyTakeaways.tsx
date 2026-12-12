import { useMemo } from "react";
import { extractTakeaways } from "@/lib/articleMarkdown";

interface Props {
  content: string;
  metaDescription?: string | null;
  title: string;
}

// Shows only takeaways the article itself documents (a summary section or its own list).
// The lead is already shown above the article, so it is not repeated here, and no
// points are constructed from loose sentences.
export const KeyTakeaways = ({ content }: Props) => {
  const bullets = useMemo(() => extractTakeaways(content), [content]);
  if (bullets.length < 2) return null;

  return (
    <aside className="my-8 border-y-2 border-foreground py-5" aria-label="Kort fortalt">
      <div className="mb-3 font-sans text-[11px] font-bold uppercase tracking-widest text-destructive">
        Kort fortalt
      </div>
      <ul className="space-y-2.5">
        {bullets.map((bullet, i) => (
          <li key={i} className="relative pl-4 font-sans text-[15px] leading-[1.65] text-foreground/85 md:text-base">
            <span className="absolute left-0 top-2.5 h-1.5 w-1.5 bg-destructive" aria-hidden="true" />
            {bullet}
          </li>
        ))}
      </ul>
    </aside>
  );
};

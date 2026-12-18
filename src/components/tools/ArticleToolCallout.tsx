import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { findRelevantTool, type ToolMatchArticle } from "@/lib/tools/contextualTool";
import type { LiveTool } from "@/lib/tools/registry";

/** Selve rammen. Brukes av artikler (automatisk treff) og guider (redaksjonelt valgt kalkulator). */
export const ToolCallout = ({ tool }: { tool: LiveTool }) => {
  const Icon = tool.icon;
  const headingId = `verktoy-${tool.slug}`;

  return (
    <aside aria-labelledby={headingId} className="my-10 border-y border-border py-6" data-tool-callout={tool.slug}>
      <p
        className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        Regn selv
      </p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
        <Icon className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <h3 id={headingId} className="font-serif text-xl leading-snug text-foreground">
            {tool.name}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
          <Link
            to={`/tools/${tool.slug}`}
            className="mt-3 inline-flex items-center gap-1.5 py-1 text-sm font-medium text-link underline underline-offset-2 hover:text-foreground"
          >
            Åpne {tool.name.toLowerCase()}
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </aside>
  );
};

/** Høyst én kalkulator per artikkel. Gir ingenting, heller ikke en tom ramme, når ingen kalkulator passer. */
export const ArticleToolCallout = ({ article }: { article: ToolMatchArticle }) => {
  const tool = findRelevantTool(article);
  return tool ? <ToolCallout tool={tool} /> : null;
};

export default ArticleToolCallout;

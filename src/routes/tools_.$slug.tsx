import { createFileRoute, notFound } from "@tanstack/react-router";
import { CompoundInterestPage } from "@/components/tools/CompoundInterestPage";
import { SalaryPage } from "@/components/tools/SalaryPage";
import { SavingsGoalPage } from "@/components/tools/SavingsGoalPage";
import { COMPOUND_INTEREST_SLUG, SALARY_SLUG, SAVINGS_GOAL_SLUG, getLiveTool, toolFaqSchema } from "@/lib/tools/registry";
import { toTanStackHead } from "@/lib/routeHead";

const SITE_URL = "https://marketrends.no";

export const Route = createFileRoute("/tools_/$slug")({
  loader: ({ params }) => {
    if (!getLiveTool(params.slug)) throw notFound();
  },
  head: ({ params }) => {
    const tool = getLiveTool(params.slug);
    if (!tool) return {};
    const canonicalUrl = `${SITE_URL}/tools/${tool.slug}`;
    return toTanStackHead({
      title: tool.metaTitle,
      description: tool.metaDescription,
      canonicalUrl,
      ogType: "website",
      breadcrumbs: [
        { name: "Hjem", url: SITE_URL },
        { name: "Verktøy", url: `${SITE_URL}/tools` },
        { name: tool.name, url: canonicalUrl },
      ],
      faqSchema: toolFaqSchema(tool.faq),
    });
  },
  component: ToolRoute,
});

function ToolRoute() {
  const { slug } = Route.useParams();
  const tool = getLiveTool(slug);
  if (tool?.slug === COMPOUND_INTEREST_SLUG) return <CompoundInterestPage tool={tool} />;
  if (tool?.slug === SAVINGS_GOAL_SLUG) return <SavingsGoalPage tool={tool} />;
  if (tool?.slug === SALARY_SLUG) return <SalaryPage tool={tool} />;
  return null;
}

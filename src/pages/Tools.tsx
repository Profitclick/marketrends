import { Navigation } from "@/components/Navigation";
import { NewsFooter } from "@/components/NewsFooter";
import { SEOHead } from "@/components/SEOHead";
import { Link } from "@tanstack/react-router";
import { TOOLS } from "@/lib/tools/registry";

const BASE = "https://marketrends.no";

export default function Tools() {
  return (
    <div className="min-h-dvh bg-background">
      <SEOHead
        title="Verktøy – Kalkulatorer for finans, SaaS og startup"
        description="Praktiske norske kalkulatorer for investering, SaaS-verdsettelse, runway, burn rate, AI ROI og mer. Bygget for grunnleggere og investorer."
        canonicalUrl={`${BASE}/tools`}
        breadcrumbs={[{ name: "Hjem", url: BASE }, { name: "Verktøy", url: `${BASE}/tools` }]}
      />
      <Navigation />
      <main className="max-w-[1200px] mx-auto px-4 py-10">
        <header className="mb-12 max-w-2xl">
          <span className="text-[11px] font-bold uppercase tracking-widest text-destructive mb-3 block" style={{ fontFamily: "'Inter', sans-serif" }}>Verktøy</span>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">Kalkulatorer og verktøy</h1>
          <p className="text-lg text-muted-foreground">Praktiske verktøy for investorer, grunnleggere og operatører. Nye verktøy publiseres fortløpende.</p>
        </header>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const body = (
              <>
                <div className="flex items-center justify-between mb-2">
                  <Icon className="h-5 w-5 text-destructive" />
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground" style={{ fontFamily: "'Inter', sans-serif" }}>{tool.status === "live" ? "Tilgjengelig" : "Kommer"}</span>
                </div>
                <h3 className="text-lg font-bold leading-tight mb-2 group-hover:underline">{tool.name}</h3>
                <p className="text-sm text-muted-foreground">{tool.description}</p>
              </>
            );
            return tool.status === "live" ? (
              <Link key={tool.name} to="/tools/$slug" params={{ slug: tool.slug }} className="group block border-t-2 border-foreground pt-4">{body}</Link>
            ) : (
              <div key={tool.name} className="border-t-2 border-foreground pt-4">{body}</div>
            );
          })}
        </div>
      </main>
      <NewsFooter />
    </div>
  );
}

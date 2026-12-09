import { createFileRoute } from "@tanstack/react-router";
import Trending from "@/pages/Trending";
import { toTanStackHead } from "@/lib/routeHead";

export const Route = createFileRoute("/trending")({
  head: () =>
    toTanStackHead({
      title: "Mest omtalt – temaer og aktører i dekningen vår",
      description:
        "Oversikt over de nyeste sakene og de mest omtalte temaene og aktørene i Marketrends sin dekning av finans, krypto, AI og teknologi.",
      canonicalUrl: "https://marketrends.no/trending",
      ogType: "website",
    }),
  component: Trending,
});

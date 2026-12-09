import { CentralStories } from "./CentralStories";
import { TrendingTopics } from "./TrendingTopics";
import { TrendingEntities } from "./TrendingEntities";
import { RecommendedForYou } from "./RecommendedForYou";

interface Props {
  excludeId?: string;
}

// Standardized discovery footer for hub-style pages (knowledge, guide, etc.).
// Each list hides itself when it has nothing to show, and the columns share
// the row between the lists that remain.
export const DiscoveryFooter = ({ excludeId }: Props) => (
  <section className="border-t-2 border-foreground mt-16 pt-10">
    <RecommendedForYou limit={4} excludeId={excludeId} />
    <div className="grid gap-10 mt-8 lg:grid-flow-col lg:auto-cols-fr">
      <CentralStories limit={6} window="week" />
      <TrendingTopics limit={10} />
      <TrendingEntities limit={8} />
    </div>
  </section>
);

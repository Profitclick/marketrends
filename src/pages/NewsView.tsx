import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { loadNewsRouteData, type RouteArticle, type NewsRouteData } from "@/lib/routeData";
import { homepageMetadata } from "@/lib/routeMetadata";
import { Navigation } from "@/components/Navigation";
import { MarketTicker } from "@/components/MarketTicker";
import { HeroSection } from "@/components/HeroSection";
import { CategoryBlock } from "@/components/CategoryBlock";
import { QuickHeadlines } from "@/components/QuickHeadlines";
import { LatestNewsTicker } from "@/components/LatestNewsTicker";
import { NewsSidebar } from "@/components/NewsSidebar";
import { NewsFooter } from "@/components/NewsFooter";
import { LatestTimeline } from "@/components/LatestTimeline";
import { createImageLedger } from "@/utils/articleImages";
import { BreakingNewsBanner } from "@/components/BreakingNewsBanner";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import { TopicHubGrid } from "@/components/TopicHubGrid";
import { EditorsPicks } from "@/components/EditorsPicks";
import { RecommendedForYou } from "@/components/RecommendedForYou";
import { DeepDiveLinks } from "@/components/DeepDiveLinks";
import { planHomepage } from "@/lib/homepagePlan";
import { useRenderClock } from "@/lib/renderClock";
import { SEOHead } from "@/components/SEOHead";
import { Skeleton } from "@/components/ui/skeleton";
import NotFound from "./NotFound";

const ArticleSkeleton = () => (
  <div className="max-w-[1200px] mx-auto px-4 py-10">
    <div className="max-w-3xl">
      <Skeleton className="h-5 w-24 mb-6" />
      <Skeleton className="h-12 w-full mb-4" />
      <Skeleton className="h-6 w-3/4 mb-8" />
      <Skeleton className="aspect-video w-full mb-8" />
      <div className="space-y-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  </div>
);

const HomepageSkeleton = () => (
  <div className="max-w-[1200px] mx-auto px-4 py-8">
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7">
        <Skeleton className="aspect-[16/10] w-full" />
      </div>
      <div className="lg:col-span-5 space-y-5">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  </div>
);

const NewsView = ({ initialData }: { initialData?: NewsRouteData } = {}) => {
  const { slug } = useParams();
  const [articles, setArticles] = useState<RouteArticle[]>(initialData?.articles ?? []);
  const [selectedArticle, setSelectedArticle] = useState<RouteArticle | null>(initialData?.selectedArticle ?? null);
  const [loading, setLoading] = useState(!initialData);
  const now = useRenderClock();

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    setLoading(true);
    setSelectedArticle(null);

    loadNewsRouteData(supabase, slug)
      .then((result) => {
        if (cancelled) return;
        if (result.status === "found") {
          setArticles(result.data.articles);
          setSelectedArticle(result.data.selectedArticle);
        } else {
          setArticles([]);
          setSelectedArticle(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Error loading news route:", error);
          setArticles([]);
          setSelectedArticle(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [slug, initialData]);

  useEffect(() => {
    const channel = supabase
      .channel("articles-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "articles", filter: "published=eq.true" }, (payload) => {
        const newArticle = { ...payload.new, archived_sources: payload.new.archived_sources as string[] | null, affiliate_partners: null } as RouteArticle;
        setArticles((prev) => [newArticle, ...prev]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "articles" }, (payload) => {
        const updatedArticle = { ...payload.new, archived_sources: payload.new.archived_sources as string[] | null, affiliate_partners: null } as RouteArticle;
        if (updatedArticle.published) {
          setArticles((prev) => {
            const exists = prev.some((a) => a.id === updatedArticle.id);
            if (exists) return prev.map((a) => (a.id === updatedArticle.id ? updatedArticle : a));
            return [updatedArticle, ...prev];
          });
        } else {
          setArticles((prev) => prev.filter((a) => a.id !== updatedArticle.id));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Hero → latest headlines → timeline → primary categories → discovery → evergreen.
  // The plan puts every article in at most one primary section.
  const plan = useMemo(() => planHomepage(articles), [articles]);
  // One ledger for the page: the image-led cards take their photographs in page
  // order, and no later section may show one of them again.
  const pageImages = useMemo(() => {
    const ledger = createImageLedger();
    const leads = plan.categories.flatMap((c) => c.articles.slice(0, 1));
    return { ledger, primary: ledger.resolve("primary", [...plan.hero.slice(0, 1), ...plan.headlines, ...leads]) };
  }, [plan]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-background">
        <MarketTicker />
        <Navigation />
        {slug ? <ArticleSkeleton /> : <HomepageSkeleton />}
        <NewsFooter />
      </div>
    );
  }

  if (selectedArticle) {
    return <ArticleDetailView article={selectedArticle} allArticles={articles} />;
  }

  // /:slug is the article route. A slug that does not resolve to a published
  // article must render the explicit 404 UI instead of silently falling back
  // to the homepage. The hosting layer still determines the HTTP status.
  if (slug) {
    return <NotFound />;
  }

  const primaryIds = [...plan.hero, ...plan.headlines, ...plan.timeline, ...plan.categories.flatMap((c) => c.articles)].map((a) => a.id);
  const heroLead = plan.hero[0];

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <a href="#main-content" className="skip-link">Hopp til hovedinnhold</a>
      <SEOHead {...homepageMetadata()} />

      <MarketTicker />
      <Navigation />
      <LatestNewsTicker articles={articles.slice(0, 10)} />

      <main id="main-content" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 py-6 md:py-10 flex-1">
        <BreakingNewsBanner />
        <HeroSection articles={plan.hero} imageUrl={heroLead ? pageImages.primary.get(heroLead.id)?.src : undefined} fallbackImageUrl={heroLead ? pageImages.primary.get(heroLead.id)?.fallbackSrc : undefined} />
        <QuickHeadlines articles={plan.headlines} images={pageImages.primary} />

        {/* Timeline + main + sidebar: the timeline follows the headlines on phones and tops the side column on desktop */}
        <div className="grid lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-x-8 gap-y-12 lg:gap-x-10 lg:gap-y-10">
          <div className="lg:col-start-9 lg:col-span-4 lg:row-start-1 min-w-0">
            <LatestTimeline articles={plan.timeline} now={now} />
          </div>

          <div className="lg:col-start-1 lg:col-span-8 lg:row-start-1 lg:row-span-2 space-y-12 md:space-y-16 min-w-0">
            {plan.categories.map((cat) => (
              <CategoryBlock
                key={cat.name}
                category={cat.name}
                categorySlug={cat.slug}
                articles={cat.articles}
                leadImage={cat.articles[0] ? pageImages.primary.get(cat.articles[0].id) : undefined}
              />
            ))}

            <RecommendedForYou limit={4} excludeIds={primaryIds} imageLedger={pageImages.ledger} />
            <EditorsPicks limit={4} excludeIds={primaryIds} imageLedger={pageImages.ledger} />
            <TopicHubGrid limit={6} />
          </div>

          <aside className="lg:col-start-9 lg:col-span-4 lg:row-start-2 min-w-0">
            <div className="lg:sticky lg:top-24 space-y-8">
              <NewsSidebar articles={plan.more} />
            </div>
          </aside>
        </div>

        <DeepDiveLinks />
      </main>

      <NewsFooter />
    </div>
  );
};

export default NewsView;

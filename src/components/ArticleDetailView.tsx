import { useEffect } from "react";
import { approvedArticleImage } from "@/utils/articleImages";
import { Link } from "react-router-dom";
import { Navigation } from "@/components/Navigation";
import { MarketTicker } from "@/components/MarketTicker";
import { LatestNewsTicker } from "@/components/LatestNewsTicker";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthorByline } from "@/components/AuthorByline";
import { AffiliateDisclaimer } from "@/components/AffiliateDisclaimer";
import { RelatedArticles } from "@/components/RelatedArticles";
import { PageImageProvider } from "@/components/PageImages";
import { SemanticRelatedArticles } from "@/components/SemanticRelatedArticles";
import { TopicChips } from "@/components/TopicChips";
import { EntityChips } from "@/components/EntityChips";
import { MoreAboutTopic } from "@/components/MoreAboutTopic";
import { ArticleContent } from "@/components/ArticleContent";
import { KeyTakeaways } from "@/components/KeyTakeaways";
import { ContinueReading } from "@/components/ContinueReading";
import { FreshnessBadge } from "@/components/FreshnessBadge";
import { ReadingProgress } from "@/components/ReadingProgress";
import { RecommendedForYou } from "@/components/RecommendedForYou";
import { ContextualLinks } from "@/components/ContextualLinks";
import { ArticleToolCallout } from "@/components/tools/ArticleToolCallout";
import { SEOHead } from "@/components/SEOHead";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Home, ChevronRight } from "lucide-react";
import { calculateReadingTime } from "@/utils/authors";
import { articleMetadata, categoryPathForArticle } from "@/lib/routeMetadata";
import { logRead } from "@/lib/readingHistory";

interface Article {
  topics?: { id: string; slug: string; name: string }[];
  entities?: { id: string; slug: string; name: string; type: string }[];
  id: string;
  title: string;
  slug: string;
  content: string;
  source_name: string;
  source_url: string;
  category: string;
  tags: string[];
  meta_description: string | null;
  image_url: string | null;
  created_at: string;
  published: boolean;
  is_affiliate?: boolean;
  risk_warning?: string | null;
  archived_sources?: string[] | null;
  article_type?: string | null;
  affiliate_partners?: { name: string } | null;
}

const BASE_URL = "https://marketrends.no";

const sourceHostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

const ARTICLE_TYPE_LABELS: Record<string, string> = {
  analysis: "Analyse",
  breaking: "Siste",
  feature: "Feature",
  guide: "Guide",
};

interface ArticleDetailViewProps {
  article: Article;
  allArticles: Article[];
}

export const ArticleDetailView = ({ article, allArticles }: ArticleDetailViewProps) => {
  // Existing prerender credits the publication, not an unverified individual.
  const author = { id: "marketrends", name: "Marketrends.no", role: "Redaksjon", image: "", bio: "" };
  const readingTime = calculateReadingTime(article.content);
  const seo = articleMetadata(article);
  // Only an approved image is shown; without one the layout is deliberately text-led.
  const articleImage = approvedArticleImage(article.image_url);
  const publishedAt = new Date(article.created_at);
  const typeLabel = article.article_type ? ARTICLE_TYPE_LABELS[article.article_type.toLowerCase()] : undefined;
  const canonicalUrl = seo.canonicalUrl;
  const primarySourceHost = sourceHostname(article.source_url);
  // The primary source_url is authoritative for the original article. Keep only
  // genuinely supplemental archived sources; conflicting URLs from the same
  // publisher are suppressed to avoid contradictory source provenance.
  const supplementalSources = (article.archived_sources || []).filter((source) => {
    if (!source || source === article.source_url) return false;
    const host = sourceHostname(source);
    return !host || !primarySourceHost || host !== primarySourceHost;
  });

  useEffect(() => {
    logRead({
      slug: article.slug,
      id: article.id,
      category: article.category,
      title: article.title,
    });
  }, [article.id, article.slug, article.category, article.title]);

  const articleSchema = seo.articleSchema;

  const relatedArticles = allArticles
    .filter((a) => a.id !== article.id && a.category === article.category)
    .slice(0, 3)
    .map((a) => ({ slug: a.slug, title: a.title, category: a.category }));

  const breadcrumbs = articleMetadata(article).breadcrumbs || [];
  const categoryPath = categoryPathForArticle(article.category);

  return (
    <PageImageProvider shown={articleImage ? [articleImage] : []}>
    <div className="min-h-dvh bg-background">
      <ReadingProgress />
      <SEOHead
        title={article.title}
        description={article.meta_description || article.title}
        canonicalUrl={canonicalUrl}
        ogImage={seo.ogImage}
        ogType="article"
        publishedTime={article.created_at}
        author={author.name}
        section={article.category}
        tags={article.tags}
        breadcrumbs={breadcrumbs}
        articleSchema={articleSchema}
      />

      <MarketTicker />
      <Navigation />
      <LatestNewsTicker articles={allArticles.slice(0, 10)} />

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-14">
        <div className="max-w-[720px] mx-auto">
          {/* Breadcrumbs */}
          <nav className="flex items-center gap-2 text-[12px] text-muted-foreground mb-8" style={{ fontFamily: "'Inter', sans-serif" }}>
            <Link to="/" className="hover:text-foreground transition-colors flex items-center gap-1">
              <Home className="h-3.5 w-3.5" />
              Hjem
            </Link>
            <ChevronRight className="h-3 w-3" />
            {categoryPath ? <Link to={categoryPath} className="hover:text-foreground transition-colors">{article.category}</Link> : <span>{article.category}</span>}
          </nav>

          <article>
            <header className="mb-8">
              <span
                className="text-[11px] font-bold uppercase tracking-widest text-destructive mb-3 block"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {article.category}
                {typeLabel && <span className="text-muted-foreground font-medium ml-2">· {typeLabel}</span>}
              </span>
              <h1 className="mb-5 text-balance">
                {article.title}
              </h1>
              {article.meta_description && (
                <p className="font-sans text-lg md:text-xl text-foreground/80 leading-relaxed">
                  {article.meta_description}
                </p>
              )}
              <div className="mt-5 flex items-center gap-3 flex-wrap">
                <FreshnessBadge date={article.created_at} />
                <TopicChips articleId={article.id} initialTopics={article.topics} />
                <EntityChips articleId={article.id} initialEntities={article.entities} />
              </div>
            </header>

            <AuthorByline
              author={author}
              date={new Intl.DateTimeFormat("nb-NO", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Oslo" }).format(publishedAt)}
              dateTime={publishedAt.toISOString()}
              readingTime={readingTime}
              category={article.category}
            />

            {articleImage && (
              <figure className="my-8 md:my-10">
                <img
                  src={articleImage}
                  alt=""
                  width={1200}
                  height={675}
                  className="aspect-video w-full bg-muted object-cover"
                  loading="eager"
                  {...{ fetchpriority: "high" }}
                  decoding="async"
                />
                <figcaption className="text-[11px] text-muted-foreground mt-2" style={{ fontFamily: "'Inter', sans-serif" }}>
                  Illustrasjonsbilde
                </figcaption>
              </figure>
            )}

            {article.is_affiliate && (
              <AffiliateDisclaimer partnerName={article.affiliate_partners?.name} riskWarning={article.risk_warning} />
            )}

            <KeyTakeaways
              content={article.content}
              metaDescription={article.meta_description}
              title={article.title}
            />

            <div className="my-10">
              <ArticleContent
                content={article.content}
                relatedArticles={relatedArticles}
                title={article.title}
                lead={article.meta_description}
              />
            </div>

            <ArticleToolCallout article={article} />

            <ContinueReading articleId={article.id} category={article.category} />

            {article.tags && article.tags.length > 0 && (
              <div className="mb-8 pt-6 border-t border-border">
                <h3
                  className="font-semibold mb-3 text-[11px] uppercase tracking-widest text-muted-foreground"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Relaterte temaer
                </h3>
                <div className="flex flex-wrap gap-2">
                  {article.tags.map((tag, idx) => (
                    <Badge key={idx} variant="outline" className="text-[11px] rounded-none font-medium">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {supplementalSources.length > 0 && (
              <div className="mb-8 pt-6 border-t border-border">
                <h3
                  className="font-semibold mb-3 text-[11px] uppercase tracking-widest text-muted-foreground"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Supplerende kilder
                </h3>
                <ul className="text-sm text-muted-foreground space-y-1.5">
                  {supplementalSources.map((source, idx) => (
                    <li key={idx}>
                      <a
                        href={source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-foreground underline underline-offset-2 inline-flex items-start gap-1.5 transition-colors"
                      >
                        <ExternalLink className="h-3 w-3 mt-1 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-all">{source}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-border pt-6 mb-8">
              <a
                href={article.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 py-2 text-sm text-link underline underline-offset-2 font-medium transition-colors hover:text-foreground"
              >
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                Les originalartikkelen hos {article.source_name}
              </a>
            </div>

            <div className="border-t border-border pt-6 text-sm text-muted-foreground">
              <p>
                Publisert av <strong className="text-foreground">Marketrends.no</strong>
              </p>
              <p className="mt-2 text-sm">
                Teksten er utarbeidet med AI-assistanse på grunnlag av den oppgitte kilden, og er redaksjonelt
                bearbeidet for norske lesere.
              </p>
            </div>

            <div className="border-t-2 border-foreground pt-6 mt-8 mb-2">
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3" style={{ fontFamily: "'Inter', sans-serif" }}>
                Utforsk tema
              </h3>
              <TopicChips articleId={article.id} initialTopics={article.topics} />
            </div>

            <MoreAboutTopic articleId={article.id} />

            <SemanticRelatedArticles articleId={article.id} variant="footer" />
            <RelatedArticles
              currentArticle={{ id: article.id, category: article.category, tags: article.tags || [] }}
              allArticles={allArticles}
              variant="footer"
            />
            <ContextualLinks sourceType="article" sourceSlug={article.slug} title="Mer på Marketrends" />
          </article>

          <RecommendedForYou limit={4} excludeId={article.id} />
        </div>
      </main>


      <NewsFooter />
    </div>
    </PageImageProvider>
  );
};

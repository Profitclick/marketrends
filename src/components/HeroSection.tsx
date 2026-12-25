import { formatOsloDate } from "@/lib/osloDate";
import { Link } from "react-router-dom";
import { cardImage } from "@/utils/articleImages";
import { getCategoryFallbackImage } from "@/utils/seo";
import { ArticleImage } from "@/components/ArticleImage";

interface Article {
  id: string;
  title: string;
  slug: string;
  category: string;
  image_url?: string | null;
  created_at: string;
  meta_description?: string | null;
  article_type?: string | null;
}

interface HeroSectionProps {
  articles: Article[];
  /** Lead image chosen by the page, so no other section repeats it. */
  imageUrl?: string;
  fallbackImageUrl?: string;
}

export const HeroSection = ({ articles, imageUrl: pageImageUrl, fallbackImageUrl }: HeroSectionProps) => {
  if (articles.length === 0) return null;

  const mainArticle = articles[0];
  const secondaryArticles = articles.slice(1, 4);
  const imageUrl = pageImageUrl || cardImage(mainArticle, 0);

  return (
    <section className="mb-10 md:mb-12" aria-label="Toppsaker">
      <div className="mb-5 border-t-2 border-header-footer pt-3">
        <p className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-header-footer">Toppsaker</p>
      </div>
      <div className="grid lg:grid-cols-12 gap-7 lg:gap-8 items-start">
        {/* Main hero */}
        <div className="lg:col-span-8 min-w-0">
          <Link to={`/${mainArticle.slug}`} className="group block">
            <div className="homepage-lead relative overflow-hidden rounded-[4px] bg-header-footer ring-1 ring-border/60 shadow-sm">
              <div className="absolute inset-0">
              <ArticleImage
                src={imageUrl}
                fallbackSrc={fallbackImageUrl ?? getCategoryFallbackImage(mainArticle.category, 1)}
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover"
              />
              </div>
              <div className="homepage-lead-scrim absolute inset-0" aria-hidden="true" />
              <div className="homepage-lead-copy relative p-5 sm:p-7 md:p-8">
                <span
                  className="inline-block font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-header-footer-foreground mb-3"
                >
                  {mainArticle.category}
                </span>
                <h1 className="homepage-lead-title text-header-footer-foreground mb-3 group-hover:underline decoration-1 underline-offset-4">
                  {mainArticle.title}
                </h1>
                {mainArticle.meta_description && (
                  <p className="text-sm md:text-base text-header-footer-foreground leading-relaxed max-w-2xl">
                    {mainArticle.meta_description}
                  </p>
                )}
                <time dateTime={mainArticle.created_at} className="mt-4 block font-sans text-xs text-header-footer-foreground">
                  {formatOsloDate(mainArticle.created_at, "d. MMM yyyy")}
                </time>
              </div>
            </div>
          </Link>
        </div>

        {/* Secondary: text-led, so the lead story stays the only image in the block */}
        <div className="lg:col-span-4 min-w-0 flex flex-col divide-y divide-border lg:border-l lg:border-border lg:pl-6">
          {secondaryArticles.map((article) => (
            <Link key={article.id} to={`/${article.slug}`} className="group block py-5 first:pt-0 last:pb-0">
              <span className="text-[10px] font-bold font-sans uppercase tracking-widest text-destructive mb-1.5 block">
                {article.category}
              </span>
              <h2 className="text-xl md:text-2xl font-bold leading-tight text-foreground group-hover:underline decoration-1 underline-offset-4">
                {article.title}
              </h2>
              {article.meta_description && (
                <p className="text-sm text-muted-foreground leading-6 line-clamp-2 mt-1.5">{article.meta_description}</p>
              )}
              <time dateTime={article.created_at} className="text-[11px] font-sans text-muted-foreground mt-2 block">
                {formatOsloDate(article.created_at, "d. MMM yyyy")}
              </time>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

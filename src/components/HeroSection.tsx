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
    <section className="mb-14 md:mb-16" aria-label="Toppsaker">
      <div className="grid lg:grid-cols-12 gap-7 lg:gap-10">
        {/* Main hero */}
        <div className="lg:col-span-8">
          <Link to={`/${mainArticle.slug}`} className="group block">
            <div className="relative overflow-hidden rounded-[4px] aspect-[16/10] lg:aspect-[16/9] bg-muted ring-1 ring-border/60 shadow-sm">
              <ArticleImage
                src={imageUrl}
                fallbackSrc={fallbackImageUrl ?? getCategoryFallbackImage(mainArticle.category, 1)}
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 md:p-8">
                <span
                  className="inline-block text-[11px] font-bold uppercase tracking-widest text-red-400 mb-2"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {mainArticle.category}
                </span>
                <h1 className="text-white mb-3 group-hover:underline decoration-2 underline-offset-4 text-balance">
                  {mainArticle.title}
                </h1>
                {mainArticle.meta_description && (
                  <p className="text-sm md:text-base text-white/80 leading-relaxed line-clamp-2 max-w-2xl">
                    {mainArticle.meta_description}
                  </p>
                )}
              </div>
            </div>
          </Link>
        </div>

        {/* Secondary: text-led, so the lead story stays the only image in the block */}
        <div className="lg:col-span-4 flex flex-col divide-y divide-border lg:border-l lg:border-border lg:pl-6">
          {secondaryArticles.map((article) => (
            <Link key={article.id} to={`/${article.slug}`} className="group block py-5 first:pt-0 last:pb-0">
              <span className="text-[10px] font-bold font-sans uppercase tracking-widest text-destructive mb-1.5 block">
                {article.category}
              </span>
              <h2 className="text-lg md:text-xl font-bold leading-snug text-foreground line-clamp-3 group-hover:underline decoration-1 underline-offset-2">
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

import { generateArticleSchema } from "@/utils/seo";
import { approvedArticleImage } from "@/utils/articleImages";

import { CATEGORY_MAP } from "@/lib/routeData";
import type { ClusterConfig } from "@/config/clusters";
import type {
  CategoryDefinition,
  EntityRouteEntity,
  TopicRouteArticle,
  TopicRouteEntity,
  TopicRouteTopic,
  GuideRoutePage,
  KnowledgeRoutePage,
  CompareRoutePage,
  SearchIntentRouteIntent,
  SearchIntentRoutePillar,
  RouteArticle,
} from "@/lib/routeData";

export const SITE_URL = "https://marketrends.no";

function visibleFaqSchema(value: unknown): object | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is { q: string; a: string } =>
    !!item && typeof item.q === "string" && typeof item.a === "string" &&
    !!item.q.trim() && !!item.a.trim());
  return items.length ? {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
    })),
  } : undefined;
}

export function categoryPathForArticle(category: string): string | undefined {
  const slug = Object.keys(CATEGORY_MAP).find(key => CATEGORY_MAP[key].name === category);
  return slug ? "/kategori/" + slug : undefined;
}

export interface RouteSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage?: string;
  ogType?: "website" | "article";
  tags?: string[];
  breadcrumbs?: { name: string; url: string }[];
  articleSchema?: object;
  faqSchema?: object;
  publishedTime?: string;
  modifiedTime?: string;
  author?: string;
  section?: string;
}

export function homepageMetadata(): RouteSeoMetadata {
  return {
    title: "Norsk Fintech, Krypto & Markedsnyheter",
    description: "Norges ledende kilde for markedstrender, fintech, krypto, AI og startup-nyheter. Oppdatert døgnet rundt med de siste nyhetene innen teknologi og finans.",
    canonicalUrl: `${SITE_URL}/`,
    ogType: "website",
  };
}


export function articleMetadata(
  article: RouteArticle,

): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/${article.slug}`;
  // Unapproved images never reach share previews or structured data; the brand image is used instead.
  const image = approvedArticleImage(article.image_url) ?? undefined;
  const description = article.meta_description || article.title;
  const wordCount = article.content.split(/\s+/).filter((word) => word.length > 0).length;

  return {
    title: article.title,
    description,
    canonicalUrl,
    ogImage: image,
    ogType: "article",
    publishedTime: article.created_at,
    modifiedTime: article.updated_at || article.created_at,
    author: "Marketrends.no",
    section: article.category,
    tags: article.tags || [],
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      ...(categoryPathForArticle(article.category) ? [{ name: article.category, url: SITE_URL + categoryPathForArticle(article.category) }] : []),
      { name: article.title.substring(0, 50), url: canonicalUrl },
    ],
    articleSchema: generateArticleSchema({
      title: article.title,
      description,
      image,
      url: canonicalUrl,
      author: "Marketrends.no",
      publishedTime: article.created_at,
      modifiedTime: article.updated_at || article.created_at,
      category: article.category,
      tags: article.tags || [],
      wordCount,
      sourceUrl: article.source_url,
      authorType: "Organization",
    }),
  };
}

export function clusterMetadata(cluster: ClusterConfig): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}${cluster.vertical || `/${cluster.slug}`}`;
  return {
    title: `${cluster.name} – tema, analyse og guider | Marketrends`,
    description: cluster.intro,
    canonicalUrl,
    ogType: "website",
    articleSchema: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: cluster.name,
      description: cluster.intro,
      url: canonicalUrl,
    },
    faqSchema: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: cluster.faq.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: { "@type": "Answer", text: faq.a },
      })),
    },
  };
}

export function categoryMetadata(slug: string, category: CategoryDefinition): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/kategori/${slug}`;
  return {
    title: `${category.name} - Norsk nyhetsportal`,
    description: category.description,
    canonicalUrl,
    ogType: "website",
    tags: category.keywords.split(", "),
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      { name: category.name, url: canonicalUrl },
    ],
  };
}

export function topicMetadata(
  topic: TopicRouteTopic,
  articles: TopicRouteArticle[],
  hero: TopicRouteArticle | null,
  entities: TopicRouteEntity[],
): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/topic/${topic.slug}`;
  const description = topic.meta_description || topic.description || `Følg ${topic.name} på Marketrends.no.`;
  return {
    title: topic.meta_title || `${topic.name} – nyheter og analyse`,
    description,
    canonicalUrl,
    ogType: "website",
    ogImage: approvedArticleImage(topic.og_image) ?? approvedArticleImage(hero?.image_url) ?? undefined,
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      { name: "Tema", url: `${SITE_URL}/` },
      { name: topic.name, url: canonicalUrl },
    ],
    articleSchema: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: topic.name,
      description: topic.description || topic.meta_description || `Nyheter og analyse om ${topic.name}`,
      url: canonicalUrl,
      inLanguage: "nb-NO",
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: articles.length,
        itemListElement: articles.slice(0, 20).map((article, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${SITE_URL}/${article.slug}`,
          name: article.title,
        })),
      },
    },
    tags: entities.slice(0, 5).map((entity) => entity.name),
  };
}

const schemaType: Record<string, string> = {
  person: "Person",
  company: "Organization",
  organization: "Organization",
  government: "GovernmentOrganization",
  product: "Product",
  location: "Place",
  technology: "Thing",
  cryptocurrency: "Thing",
  asset: "Thing",
};

export function entityMetadata(entity: EntityRouteEntity): {
  seo: RouteSeoMetadata;
  entitySchema: object;
  facts: string[];
  faqs: { q: string; a: string }[];
} {
  const canonicalUrl = `${SITE_URL}/entity/${entity.slug}`;
  const description =
    entity.meta_description ||
    entity.summary ||
    entity.description ||
    `Følg ${entity.name} på Marketrends. Nyheter, analyse og redaksjonell kontekst om ${entity.name}.`;
  const facts = Array.isArray(entity.key_facts) ? entity.key_facts.filter((x): x is string => typeof x === "string") : [];
  const isFaq = (value: unknown): value is { q: string; a: string } => {
    if (!value || typeof value !== "object") return false;
    const record = value as Record<string, unknown>;
    return typeof record.q === "string" && typeof record.a === "string";
  };
  const faqs = Array.isArray(entity.faqs) ? entity.faqs.filter(isFaq) : [];

  return {
    seo: {
      title: entity.meta_title || `${entity.name} – Nyheter, analyse og kontekst`,
      description,
      canonicalUrl,
      ogImage: approvedArticleImage(entity.og_image) ?? undefined,
      ogType: "website",
      breadcrumbs: [
        { name: "Forsiden", url: SITE_URL },
        { name: entity.name, url: canonicalUrl },
      ],
      faqSchema: faqs.length
        ? {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((faq) => ({
              "@type": "Question",
              name: faq.q,
              acceptedAnswer: { "@type": "Answer", text: faq.a },
            })),
          }
        : undefined,
    },
    entitySchema: {
      "@context": "https://schema.org",
      "@type": schemaType[entity.type] || "Thing",
      name: entity.name,
      alternateName: entity.aliases || [],
      description,
      url: canonicalUrl,
      ...(entity.wikidata_id && { sameAs: [`https://www.wikidata.org/wiki/${entity.wikidata_id}`] }),
      ...(entity.og_image && { image: entity.og_image }),
    },
    facts,
    faqs,
  };
}


export function guideMetadata(page: GuideRoutePage): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/guide/${page.slug}`;
  const steps = Array.isArray(page.steps_json) ? page.steps_json as { title: string; description: string }[] : [];
  return {
    title: page.meta_title || page.title,
    description: page.meta_description || page.summary || page.title,
    canonicalUrl,
    ogType: "article",
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      { name: page.title, url: canonicalUrl },
    ],
    articleSchema: {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: page.title,
      description: page.summary || page.meta_description,
      step: steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.title,
        text: step.description,
      })),
    },
  };
}

export function knowledgeMetadata(page: KnowledgeRoutePage): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/knowledge/${page.slug}`;
  return {
    title: page.meta_title || page.title,
    description: page.meta_description || page.summary || page.title,
    canonicalUrl,
    ogType: "article",
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      { name: page.title, url: canonicalUrl },
    ],
    faqSchema: visibleFaqSchema(page.faq_json),
  };
}

export function compareMetadata(page: CompareRoutePage): RouteSeoMetadata {
  const canonicalUrl = `${SITE_URL}/compare/${page.slug}`;
  return {
    title: page.meta_title || page.title,
    description: page.meta_description || page.summary || page.title,
    canonicalUrl,
    ogType: "article",
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      { name: page.title, url: canonicalUrl },
    ],
    faqSchema: visibleFaqSchema(page.faq_json),
  };
}

export const INTENT_LABEL: Record<string, string> = {
  informational: "Kunnskap",
  commercial: "Vurdering",
  transactional: "Guide",
  comparison: "Sammenligning",
};

export function searchIntentMetadata(
  intent: SearchIntentRouteIntent,
  pillar: SearchIntentRoutePillar | null,
): RouteSeoMetadata {
  const meta = intent.meta || {};
  const canonicalUrl = `${SITE_URL}/intent/${intent.target_slug}`;
  const title = meta.title || intent.keyword;
  return {
    title: meta.meta_title || title,
    description: meta.meta_description || meta.summary || title,
    canonicalUrl,
    ogType: "article",
    breadcrumbs: [
      { name: "Hjem", url: SITE_URL },
      ...(pillar?.target_slug
        ? [{ name: pillar.keyword, url: `${SITE_URL}/intent/${pillar.target_slug}` }]
        : []),
      { name: title, url: canonicalUrl },
    ],
    faqSchema: visibleFaqSchema(intent.geo_blocks?.faq),
  };
}

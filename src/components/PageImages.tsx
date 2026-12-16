import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  createImageLedger,
  resolveArticleImages,
  type ArticleImageInput,
  type ImageLedger,
  type ResolvedArticleImage,
} from "@/utils/articleImages";

const PageImageContext = createContext<ImageLedger | null>(null);

interface ProviderProps {
  /** Photographs the page itself already shows (and holds in reserve). */
  shown?: string[];
  children: ReactNode;
}

/**
 * One image ledger for the sections inside it. Blocks that load their own stories
 * (recommended, related, continue reading) claim through it, so they repeat neither
 * the page's photographs nor each other's.
 */
export const PageImageProvider = ({ shown, children }: ProviderProps) => {
  const key = (shown ?? []).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ledger = useMemo(() => createImageLedger(shown ?? []), [key]);
  return <PageImageContext.Provider value={ledger}>{children}</PageImageContext.Provider>;
};

/** Every photograph a resolved set shows or keeps as its replacement. */
export const shownImages = (resolved: Map<string, ResolvedArticleImage>): string[] =>
  [...resolved.values()].flatMap((image) => [image.src, image.fallbackSrc]);

/**
 * Images for one section. With a ledger (passed in or from the page) nothing shown
 * elsewhere is repeated; without one the section is still unique within itself.
 */
export function usePageImages(
  section: string,
  articles: ArticleImageInput[],
  explicit?: ImageLedger,
): Map<string, ResolvedArticleImage> {
  const fromPage = useContext(PageImageContext);
  const ledger = explicit ?? fromPage;
  const ids = articles.map((article) => article.id).join(",");
  return useMemo(
    () => (ledger ? ledger.resolve(section, articles) : resolveArticleImages(articles)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ledger, section, ids],
  );
}

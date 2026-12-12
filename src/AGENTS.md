# src rules
- Stored article Markdown is parsed only by `src/lib/articleMarkdown.ts`, and body typography lives only in the `.article-content` rules in `src/index.css`. Why: one safe link policy and one type scale for articles, guides and explainers.
- Every public image (cards, article pages, og:image, JSON-LD) is chosen through `approvedArticleImage()` / `cardImage()` in `src/utils/articleImages.ts`; never render `articles.image_url` directly, and generic illustrations take `alt=""`. Why: a host name is not proof of usage rights, so only the documented illustration sets may be shown.

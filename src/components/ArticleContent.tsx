import { Link } from "react-router-dom";
import { Fragment, useMemo, type ReactNode } from "react";
import { parseArticle, parseInline, type Inline } from "@/lib/articleMarkdown";

interface ArticleContentProps {
  content: string;
  relatedArticles?: { slug: string; title: string; category: string }[];
  /** Page H1 and lead, so a stored repeat of either is not shown twice. */
  title?: string | null;
  lead?: string | null;
}

const renderInline = (nodes: Inline[]): ReactNode =>
  nodes.map((node, index) => {
    if (node.kind === "text") return <Fragment key={index}>{node.text}</Fragment>;
    if (node.kind === "strong") return <strong key={index}>{renderInline(node.children)}</strong>;
    if (node.kind === "em") return <em key={index}>{renderInline(node.children)}</em>;
    if (node.external) {
      return (
        <a key={index} href={node.href} target="_blank" rel="noopener noreferrer">
          {renderInline(node.children)}
        </a>
      );
    }
    if (node.href.startsWith("#")) {
      return (
        <a key={index} href={node.href}>
          {renderInline(node.children)}
        </a>
      );
    }
    return (
      <Link key={index} to={node.href}>
        {renderInline(node.children)}
      </Link>
    );
  });

const inline = (text: string) => renderInline(parseInline(text));

export const ArticleContent = ({ content, relatedArticles, title, lead }: ArticleContentProps) => {
  const blocks = useMemo(() => parseArticle(content, { title, lead }), [content, title, lead]);
  const toc = blocks.filter((block) => block.kind === "heading");
  const related = relatedArticles?.[0];
  let paragraphCount = 0;

  return (
    <div className="article-content">
      {toc.length > 2 && (
        <details className="article-toc">
          <summary>Innhold ({toc.length})</summary>
          <nav aria-label="Innhold i artikkelen">
            <ol>
              {toc.map((item) =>
                item.kind === "heading" ? (
                  <li key={item.id} className={item.level === 3 ? "article-toc-sub" : undefined}>
                    <a href={`#${item.id}`}>{item.text}</a>
                  </li>
                ) : null,
              )}
            </ol>
          </nav>
        </details>
      )}

      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading":
            return block.level === 2 ? (
              <h2 key={index} id={block.id}>{block.text}</h2>
            ) : (
              <h3 key={index} id={block.id}>{block.text}</h3>
            );
          case "list":
            return block.ordered ? (
              <ol key={index}>{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ol>
            ) : (
              <ul key={index}>{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ul>
            );
          case "quote":
            return <blockquote key={index}>{inline(block.text)}</blockquote>;
          case "table":
            return (
              <div key={index} className="article-table" role="region" aria-label="Tabell" tabIndex={0}>
                <table>
                  <thead>
                    <tr>{block.header.map((cell, i) => <th key={i} scope="col">{inline(cell)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r}>{row.map((cell, i) => <td key={i}>{inline(cell)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "paragraph": {
            paragraphCount++;
            return (
              <Fragment key={index}>
                {paragraphCount === 4 && related && (
                  <aside className="article-aside">
                    <span>Les også</span>
                    <Link to={`/${related.slug}`}>{related.title}</Link>
                  </aside>
                )}
                <p className={paragraphCount === 1 ? "article-first" : undefined}>{inline(block.text)}</p>
              </Fragment>
            );
          }
        }
      })}
    </div>
  );
};

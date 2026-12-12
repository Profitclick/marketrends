// Deterministic, dependency-free parser for the stored article Markdown.
// It only reshapes what is stored; it never adds, rewrites or drops facts.

export type Block =
  | { kind: "heading"; level: 2 | 3; text: string; id: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] };

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "em"; children: Inline[] }
  | { kind: "link"; href: string; external: boolean; children: Inline[] };

const SITE_HOSTS = new Set(["marketrends.no", "www.marketrends.no"]);

/** Heading id that keeps æ, ø, å and other letters; ASCII headings keep their earlier id. */
export const headingId = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .substring(0, 50) || "avsnitt";

const comparable = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[*_`#>]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const SITE_ORIGIN = "https://marketrends.no";

/**
 * Only http(s), mailto and same-site paths or fragments are ever turned into links.
 * The decision is made on the normalised URL, never on the raw text.
 */
export const safeHref = (raw: string): { href: string; external: boolean } | null => {
  const value = raw.trim();
  // Browsers read "\\" as "/", so "/\\host" and "https:\\host" would leave the site.
  if (!value || /[\u0000-\u001f\u007f\s\\]/.test(value)) return null;
  if (value.startsWith("#")) return { href: value, external: false };
  if (value.startsWith("/")) {
    if (value.startsWith("//")) return null;
    let local: URL;
    try {
      local = new URL(value, SITE_ORIGIN);
    } catch {
      return null;
    }
    if (local.origin !== SITE_ORIGIN) return null;
    return { href: `${local.pathname}${local.search}${local.hash}`, external: false };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol === "mailto:") return url.pathname.includes("@") ? { href: url.toString(), external: true } : null;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!/^https?:\/\/[^/]/i.test(value) || !url.hostname || url.username || url.password) return null;
  if (SITE_HOSTS.has(url.hostname.toLowerCase())) {
    return { href: `${url.pathname}${url.search}${url.hash}`, external: false };
  }
  return { href: url.toString(), external: true };
};

const INLINE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|\*([^*\s][^*]*?)\*|(https?:\/\/[^\s<>()[\]]+)/g;

/** `insideLink` keeps link text flat: HTML does not allow an anchor inside an anchor. */
export const parseInline = (text: string, insideLink = false): Inline[] => {
  const out: Inline[] = [];
  const pushText = (value: string) => {
    if (value) out.push({ kind: "text", text: value });
  };
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    pushText(text.slice(last, index));
    last = index + match[0].length;
    const [whole, label, target, strong, em, bare] = match;
    if (label !== undefined && target !== undefined) {
      const link = safeHref(target);
      if (link && !insideLink) out.push({ kind: "link", ...link, children: parseInline(label, true) });
      else out.push(...parseInline(label, insideLink));
    } else if (strong !== undefined) {
      out.push({ kind: "strong", children: parseInline(strong, insideLink) });
    } else if (em !== undefined) {
      out.push({ kind: "em", children: parseInline(em, insideLink) });
    } else if (bare !== undefined) {
      const trailing = bare.match(/[.,;:!?'"»]+$/)?.[0] ?? "";
      const url = trailing ? bare.slice(0, -trailing.length) : bare;
      const link = insideLink ? null : safeHref(url);
      if (link) out.push({ kind: "link", ...link, children: [{ kind: "text", text: url }] });
      else pushText(url);
      pushText(trailing);
    } else {
      pushText(whole);
    }
  }
  pushText(text.slice(last));
  return out;
};

const tableCells = (line: string): string[] =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());

export interface ParseOptions {
  /** Page H1; a stored leading heading that repeats it is not rendered twice. */
  title?: string | null;
  /** Lead shown above the body; a first paragraph that repeats it is not rendered twice. */
  lead?: string | null;
}

export const parseArticle = (content: string, options: ParseOptions = {}): Block[] => {
  const lines = (content || "")
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .split("\n");

  const blocks: Block[] = [];
  const usedIds = new Map<string, number>();
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];
  let table: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      let text = paragraph.join(" ").trim();
      // Stored ingress convention: a paragraph wrapped in ** is a lead, not bold body text.
      text = text.replace(/^\*\*Ingress:\*\*\s*/i, "");
      if (/^\*\*[^*]+\*\*$/.test(text)) text = text.slice(2, -2);
      text = text.replace(/^Ingress:\s*/i, "");
      if (text) blocks.push({ kind: "paragraph", text });
      paragraph = [];
    }
    if (list) {
      blocks.push({ kind: "list", ...list });
      list = null;
    }
    if (quote.length) {
      blocks.push({ kind: "quote", text: quote.join(" ").trim() });
      quote = [];
    }
    if (table.length) {
      const [head, divider, ...rest] = table;
      if (head && divider && /^\s*\|?\s*:?-{2,}/.test(divider)) {
        blocks.push({ kind: "table", header: tableCells(head), rows: rest.map(tableCells) });
      } else {
        blocks.push({ kind: "paragraph", text: table.join(" ") });
      }
      table = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      flush();
      const text = (heading[2] ?? "").replace(/\*\*/g, "").trim();
      const base = headingId(text);
      const seen = usedIds.get(base) ?? 0;
      usedIds.set(base, seen + 1);
      blocks.push({
        kind: "heading",
        level: (heading[1] ?? "").length >= 3 ? 3 : 2,
        text,
        id: seen === 0 ? base : `${base}-${seen + 1}`,
      });
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      const ordered = !bullet;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push(((bullet ?? numbered)?.[1] ?? "").trim());
      continue;
    }
    if (line.startsWith(">")) {
      if (!quote.length) flush();
      quote.push(line.replace(/^>\s?/, ""));
      continue;
    }
    if (/^\|.*\|$/.test(line)) {
      if (!table.length) flush();
      table.push(line);
      continue;
    }
    if (list || quote.length || table.length) flush();
    paragraph.push(line);
  }
  flush();

  // Remove only exact repeats of what the page already shows above the body.
  const title = options.title ? comparable(options.title) : "";
  const lead = options.lead ? comparable(options.lead) : "";
  const first = blocks[0];
  if (title && first?.kind === "heading" && comparable(first.text) === title) blocks.shift();
  const firstParagraph = blocks.findIndex((block) => block.kind === "paragraph");
  const candidate = blocks[firstParagraph];
  if (lead && candidate?.kind === "paragraph" && comparable(candidate.text) === lead) {
    blocks.splice(firstParagraph, 1);
  }
  return blocks;
};

/** Documented takeaways only: an explicit summary section, else the article's own first list. */
export const extractTakeaways = (content: string): string[] => {
  const blocks = parseArticle(content);
  const clean = (item: string) => item.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
  const summaryAt = blocks.findIndex(
    (block) =>
      block.kind === "heading" &&
      /(nøkkelpunkt|hovedpunkt|kort fortalt|tldr|oppsumm|key takeaway)/i.test(block.text),
  );
  const afterSummary = summaryAt >= 0 ? blocks[summaryAt + 1] : undefined;
  if (afterSummary?.kind === "list" && afterSummary.items.length >= 2) {
    return afterSummary.items.map(clean).slice(0, 5);
  }
  const firstList = blocks.find((block) => block.kind === "list" && !block.ordered);
  if (firstList?.kind === "list") {
    const items = firstList.items.map(clean).filter((item) => item.length > 10 && item.length < 240);
    if (items.length >= 3) return items.slice(0, 5);
  }
  return [];
};

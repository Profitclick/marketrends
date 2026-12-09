import { normalizeImageUrl } from "./image-url.ts";

export interface RSSItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  content?: string;
  imageUrl?: string;
}

const cdata = (value: string | undefined) =>
  (value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();

/**
 * RSS 2.0, RDF and Atom. Item tags may carry attributes (`<item rdf:about="…">`),
 * and every text field may be wrapped in CDATA, the publication date included.
 */
export function parseRSS(xmlText: string, maxItems: number = 5, includeIncomplete = false): RSSItem[] {
  const items: RSSItem[] = [];
  const itemRegex = /<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  const matches = [...xmlText.matchAll(itemRegex)];

  for (const match of matches.slice(0, maxItems)) {
    const x = match[2] ?? "";
    const title = cdata(x.match(/<title(?:[^>]*)>([\s\S]*?)<\/title>/i)?.[1]);
    const link = cdata(x.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i)?.[1]) ||
      x.match(/<link[^>]*href="([^"]+)"/i)?.[1] || "";
    const description = cdata(x.match(/<description(?:[^>]*)>([\s\S]*?)<\/description>/i)?.[1]) ||
      cdata(x.match(/<summary(?:[^>]*)>([\s\S]*?)<\/summary>/i)?.[1]);
    const content = cdata(x.match(/<content:encoded(?:[^>]*)>([\s\S]*?)<\/content:encoded>/i)?.[1]);
    const pubDate = cdata(x.match(/<pubDate(?:[^>]*)>([\s\S]*?)<\/pubDate>/i)?.[1]) ||
      cdata(x.match(/<published(?:[^>]*)>([\s\S]*?)<\/published>/i)?.[1]) ||
      cdata(x.match(/<updated(?:[^>]*)>([\s\S]*?)<\/updated>/i)?.[1]) ||
      cdata(x.match(/<dc:date(?:[^>]*)>([\s\S]*?)<\/dc:date>/i)?.[1]);
    const imageUrl = x.match(/<media:content[^>]*url="([^"]+)"/i)?.[1] ||
      x.match(/<enclosure[^>]*url="([^"]+)"/i)?.[1] ||
      x.match(/<image>[\s\S]*?<url>([^<]+)<\/url>/i)?.[1] || "";

    if (includeIncomplete || (title && link)) {
      const image = includeIncomplete ? undefined : normalizeImageUrl(imageUrl) ?? undefined;
      items.push({ title, link, description, pubDate, content, ...(image ? { imageUrl: image } : {}) });
    }
  }
  return items;
}

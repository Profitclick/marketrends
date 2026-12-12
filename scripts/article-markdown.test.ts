import { describe, expect, test } from "bun:test";
import { extractTakeaways, headingId, parseArticle, parseInline, safeHref } from "../src/lib/articleMarkdown";

describe("article markdown rendering rules", () => {
  test("markdown links and bare source URLs become links; unsafe protocols never do", () => {
    const nodes = parseInline("Se [CoinDesk](https://www.coindesk.com/a) og [x](javascript:alert(1)).");
    expect(nodes.filter((n) => n.kind === "link")).toHaveLength(1);
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("https://marketrends.no/ai")).toEqual({ href: "/ai", external: false });
  });

  test("the SSB credit line links both the source and the licence, and keeps the adaptation note", () => {
    const line =
      "Kilde: Statistisk sentralbyrå (https://www.ssb.no/x). Lisens: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/deed.no). Bearbeidet og redaksjonelt oppsummert av Marketrends.no.";
    const nodes = parseInline(line);
    const links = nodes.flatMap((n) => (n.kind === "link" ? [n.href] : []));
    expect(links).toEqual(["https://www.ssb.no/x", "https://creativecommons.org/licenses/by/4.0/deed.no"]);
    const text = nodes.map((n) => (n.kind === "text" ? n.text : "")).join("");
    expect(text).toContain("Bearbeidet og redaksjonelt oppsummert av Marketrends.no.");
  });

  test("heading ids keep æ, ø and å, stay stable for ASCII, and never collide", () => {
    expect(headingId("Økonomi og børs på vei opp")).toBe("økonomi-og-børs-på-vei-opp");
    expect(headingId("Hva betyr dette?")).toBe("hva-betyr-dette");
    const ids = parseArticle("## Bakgrunn\n\ntekst\n\n## Bakgrunn\n\ntekst").flatMap((b) =>
      b.kind === "heading" ? [b.id] : [],
    );
    expect(ids).toEqual(["bakgrunn", "bakgrunn-2"]);
  });

  test("stored repeats of the title and lead are dropped, nothing else", () => {
    const blocks = parseArticle("# Min tittel\n\n**En ingress.**\n\nFørste avsnitt.\n\n- a\n- b", {
      title: "Min tittel",
      lead: "En ingress.",
    });
    expect(blocks.map((b) => b.kind)).toEqual(["paragraph", "list"]);
    expect(parseArticle("# Annen tittel\n\nTekst", { title: "Min tittel" })[0]).toMatchObject({
      kind: "heading",
      level: 2,
    });
  });

  test("takeaways come only from the article's own summary section or list", () => {
    expect(extractTakeaways("En lang setning uten liste. Enda en setning som står i brødteksten her.")).toEqual([]);
    expect(extractTakeaways("## Kort fortalt\n\n- Første punkt\n- Andre punkt\n\nTekst")).toEqual([
      "Første punkt",
      "Andre punkt",
    ]);
  });
});

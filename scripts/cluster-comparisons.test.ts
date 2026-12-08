import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { CLUSTERS, getCluster } from "../src/config/clusters";
import { loadClusterRouteData, type MarketrendsDataClient } from "../src/lib/routeData";
import { clusterMetadata } from "../src/lib/routeMetadata";

// SEO-09C regression tests. Fixtures are technical test data only, not editorial facts.

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

const ENTITY = {
  chatgpt: "863a6a5c-79f7-4a2e-bb91-7b16ab21c381",
  claude: "694cb358-bae7-44e8-876a-dc10a1d3de95",
  nvidia: "bbda4af7-ff76-4b70-8d1f-1d507fc3a136",
  openai: "0610fb12-3dac-4830-aa5d-ed83b33b09ae",
  anthropic: "c379eb03-b1d5-40d1-86a7-ab3635b15088",
  bitcoin: "11111111-1111-4111-8111-111111111111",
} as const;

/** Minimal stand-in for the query builder: applies eq/in filters on plain columns. */
function stubClient(tables: Tables): MarketrendsDataClient {
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    let limit: number | undefined;
    const result = () => ({ data: limit === undefined ? rows : rows.slice(0, limit), error: null });
    const builder = {
      select: () => builder,
      order: () => builder,
      eq: (column: string, value: unknown) => {
        if (!column.includes(".")) rows = rows.filter((row) => row[column] === value);
        return builder;
      },
      in: (column: string, values: unknown[]) => {
        rows = rows.filter((row) => values.includes(row[column]));
        return builder;
      },
      limit: (count: number) => {
        limit = count;
        return builder;
      },
      maybeSingle: () => Promise.resolve({ data: result().data[0] ?? null, error: null }),
      then: <T>(resolve: (value: { data: Row[]; error: null }) => T) => Promise.resolve(result()).then(resolve),
    };
    return builder;
  };
  return { from } as unknown as MarketrendsDataClient;
}

const aiSeeds: Row[] = [
  { cluster_slug: "ai", node_type: "entity", node_id: ENTITY.chatgpt },
  { cluster_slug: "ai", node_type: "entity", node_id: ENTITY.nvidia },
  { cluster_slug: "ai", node_type: "entity", node_id: ENTITY.openai },
  { cluster_slug: "ai", node_type: "entity", node_id: ENTITY.anthropic },
  { cluster_slug: "krypto", node_type: "entity", node_id: ENTITY.bitcoin },
];

const guides: Row[] = [
  { slug: "guide-a", title: "Guide A", summary: null, category: "ai", published: true },
  { slug: "guide-b", title: "Guide B", summary: null, category: "ai", published: true },
];

const comparison = (slug: string, a: string | null, b: string | null, published = true): Row => ({
  slug, title: slug, summary: null, entity_a_id: a, entity_b_id: b, published,
});

async function aiComparisons(comparisons: Row[]) {
  const result = await loadClusterRouteData(
    stubClient({
      cluster_definitions: [{ slug: "ai", guide_categories: ["ai"] }],
      cluster_seed_nodes: aiSeeds,
      comparison_pages: comparisons,
      guides,
    }),
    "ai",
  );
  if (result.status !== "found") throw new Error(`expected found, got ${result.status}`);
  return result.data;
}

describe("SEO-09C cluster comparison filter", () => {
  test("T01 both references NULL gives no cluster match", async () => {
    const data = await aiComparisons([comparison("nvidia-vs-amd", null, null)]);
    expect(data.comparisons).toEqual([]);
  });

  test("T02 entity A is an AI seed and B is NULL qualifies", async () => {
    const data = await aiComparisons([comparison("nvidia-vs-amd", ENTITY.nvidia, null)]);
    expect(data.comparisons.map((item) => item.slug)).toEqual(["nvidia-vs-amd"]);
  });

  test("T03 both references match AI seeds gives one entry, not two", async () => {
    const data = await aiComparisons([comparison("openai-vs-anthropic", ENTITY.openai, ENTITY.anthropic)]);
    expect(data.comparisons.map((item) => item.slug)).toEqual(["openai-vs-anthropic"]);
  });

  test("T04 references outside the cluster give no entry", async () => {
    const data = await aiComparisons([comparison("bitcoin-vs-ethereum", ENTITY.bitcoin, null)]);
    expect(data.comparisons).toEqual([]);
  });

  test("T05 unpublished comparison is not listed", async () => {
    const data = await aiComparisons([comparison("openai-vs-anthropic", ENTITY.openai, ENTITY.anthropic, false)]);
    expect(data.comparisons).toEqual([]);
  });

  test("T06 verified mapping lists exactly the three AI comparisons", async () => {
    const data = await aiComparisons([
      comparison("bitcoin-vs-ethereum", null, null),
      comparison("chatgpt-vs-claude", ENTITY.chatgpt, ENTITY.claude),
      comparison("coinbase-vs-binance", null, null),
      comparison("nvidia-vs-amd", ENTITY.nvidia, null),
      comparison("openai-vs-anthropic", ENTITY.openai, ENTITY.anthropic),
    ]);
    expect(data.comparisons.map((item) => item.slug).sort()).toEqual([
      "chatgpt-vs-claude",
      "nvidia-vs-amd",
      "openai-vs-anthropic",
    ]);
    expect(new Set(data.comparisons.map((item) => item.slug)).size).toBe(3);
  });

  test("T06 Claude alone does not qualify, since Claude is not an AI seed", async () => {
    const data = await aiComparisons([comparison("claude-only", null, ENTITY.claude)]);
    expect(data.comparisons).toEqual([]);
  });

  test("T07 unknown cluster resolves to not_found", async () => {
    const result = await loadClusterRouteData(stubClient({}), "__seo_nonexistent_cluster");
    expect(result.status).toBe("not_found");
  });

  test("T12 existing guides are still returned", async () => {
    const data = await aiComparisons([comparison("nvidia-vs-amd", ENTITY.nvidia, null)]);
    expect(data.guides.map((guide) => guide.slug)).toEqual(["guide-a", "guide-b"]);
  });

  test("loader filter is the unchanged entity-seed filter, with no hardcoded links", () => {
    const source = fs.readFileSync("src/lib/routeData.ts", "utf8");
    expect(source).toContain(
      '.filter((item) => entityIds.has(item.entity_a_id || "") || entityIds.has(item.entity_b_id || ""))',
    );
    for (const slug of ["chatgpt-vs-claude", "nvidia-vs-amd", "openai-vs-anthropic"]) {
      expect(source).not.toContain(slug);
      expect(fs.readFileSync("src/pages/ClusterPage.tsx", "utf8")).not.toContain(slug);
    }
  });
});

describe("SEO-09C /ai FAQ and metadata", () => {
  const ai = getCluster("ai");
  if (!ai) throw new Error("ai cluster missing");
  const metadata = clusterMetadata(ai);
  const question = "Hvordan reguleres AI i Norge?";
  const answer = ai.faq.find((faq) => faq.q === question)?.a ?? "";

  test("T08 canonical is unchanged", () => {
    expect(metadata.canonicalUrl).toBe("https://marketrends.no/ai");
  });

  test("T09 visible FAQ and FAQPage JSON-LD carry the same questions and answers", () => {
    const schema = metadata.faqSchema as {
      "@type": string;
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity.map((item) => ({ q: item.name, a: item.acceptedAnswer.text }))).toEqual(ai.faq);
    const page = fs.readFileSync("src/pages/ClusterPage.tsx", "utf8");
    expect(page).toContain("cluster.faq.map");
    expect(page).not.toContain(question);
  });

  test("T10 legal FAQ is dated and no longer claims EEA incorporation", () => {
    expect(answer).toContain("Per 8. desember 2026");
    expect(answer).toContain("(EU) 2024/1689");
    expect(answer).toContain("ennå ikke innlemmet i EØS-avtalen");
    expect(answer).toContain("Nasjonal kommunikasjonsmyndighet (Nkom)");
    expect(answer).toContain("artikkel 2");
    expect(answer).not.toContain("Norge følger EUs AI Act gjennom EØS-avtalen");
    expect(answer).not.toContain("Forbrukertilsynet");
  });

  test("T10 primary sources are recorded in the change documentation", () => {
    const readme = fs.readFileSync("docs/ops/seo-09c/README.md", "utf8");
    for (const url of [
      "https://www.efta.int/eea-lex/32024r1689",
      "https://eur-lex.europa.eu/eli/reg/2024/1689",
      "https://nkom.no/ki/regulering/hvem-handhever",
    ]) {
      expect(readme).toContain(url);
    }
  });

  test("T11 all other FAQ entries are unchanged", () => {
    const others = CLUSTERS.flatMap((cluster) => cluster.faq.map((faq) => `${cluster.slug}|${faq.q}|${faq.a}`))
      .filter((entry) => !entry.startsWith(`ai|${question}|`));
    expect(others).toEqual([
      "ai|Hva er forskjellen på generativ AI og tradisjonell maskinlæring?|Generativ AI lager nytt innhold (tekst, bilder, kode), mens tradisjonell maskinlæring klassifiserer og predikerer fra eksisterende data.",
      "krypto|Er kryptovaluta lovlig i Norge?|Ja. Krypto er lovlig, men handel og oppbevaring er skattepliktig og rapporteringskrav gjelder via Skatteetaten.",
      "krypto|Hva er MiCA?|Markets in Crypto-Assets — EUs regelverk som regulerer kryptoaktører i hele EØS, inkludert Norge.",
      "fintech|Hva er open banking?|Et regelverk (PSD2) som gir tredjeparter regulert tilgang til kundens bankdata med samtykke.",
      "startup|Hva er en pre-seed runde?|Tidligste finansieringsfase, ofte fra angels eller mikro-VC for å validere produktidé og team.",
      "investering|Hva er aksjesparekonto (ASK)?|En konto hvor gevinst ved salg av aksjer og aksjefond utsettes til uttak fra kontoen, noe som gir skattefordel ved reinvestering.",
      "daytrading|Er daytrading lovlig i Norge?|Ja, men gevinst beskattes som kapitalinntekt og krever nøyaktig dokumentasjon.",
    ]);
  });
});

describe("SEO-09C editorial proposals (GATE A artefacts)", () => {
  const slugs = ["chatgpt-vs-claude", "nvidia-vs-amd", "openai-vs-anthropic"] as const;
  const load = (slug: string) =>
    JSON.parse(fs.readFileSync(`docs/ops/seo-09c/editorial/${slug}.json`, "utf8")) as {
      slug: string; content: string; meta_title: string; meta_description: string;
      faq_json: { q: string; a: string }[];
      schema_json: { "@type": string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    };

  test("FAQ and FAQPage schema are generated from the same list", () => {
    for (const slug of slugs) {
      const doc = load(slug);
      expect(doc.slug).toBe(slug);
      expect(doc.schema_json["@type"]).toBe("FAQPage");
      expect(doc.schema_json.mainEntity.map((item) => ({ q: item.name, a: item.acceptedAnswer.text })))
        .toEqual(doc.faq_json);
    }
  });

  test("stale year and model references are gone and sources are listed", () => {
    for (const slug of slugs) {
      const text = fs.readFileSync(`docs/ops/seo-09c/editorial/${slug}.json`, "utf8");
      for (const stale of ["2024)", "for 2024", "i 2024", "GPT-4o", "3.5 Sonnet", "H100", "kommende Blackwell"]) {
        expect(text).not.toContain(stale);
      }
      const doc = load(slug);
      expect(doc.content).toContain("## Kilder");
      expect(doc.meta_description.length).toBeLessThanOrEqual(160);
      // The article renderer does not render markdown links, so sources are plain text.
      expect(doc.content).not.toMatch(/\]\(https?:/);
    }
  });

  // SEO-09C.1 review remediation.
  test("meta titles fit in 60 characters and every source is a complete HTTPS address", () => {
    for (const slug of slugs) {
      const doc = load(slug);
      expect(doc.meta_title.length).toBeLessThanOrEqual(60);
      const sources = doc.content.slice(doc.content.indexOf("## Kilder")).split("\n").filter((line) => line.startsWith("- "));
      expect(sources.length).toBeGreaterThanOrEqual(8);
      for (const line of sources) {
        expect(line, `${slug}: ${line}`).toMatch(/ https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/\S*$/);
        expect(line.replace(/https:\/\/\S+/g, ""), `${slug}: bare domain in ${line}`).not.toMatch(/[a-z0-9-]+\.(com|no|gov)\//);
      }
    }
  });

  test("corrected facts are present and the outdated claims are gone", () => {
    const raw = (slug: string) => fs.readFileSync(`docs/ops/seo-09c/editorial/${slug}.json`, "utf8");
    const openai = raw("openai-vs-anthropic");
    for (const fact of ["27. april 2026", "ikke lenger eksklusiv", "Amazon Bedrock", "8. september 2026", "Anthropic, PBC",
      "19. november 2026", "ANT", "83 dollar", "93,5 milliarder", "91,6 milliarder", "26,0 milliarder", "119,5 milliarder"]) {
      expect(openai, fact).toContain(fact);
    }
    for (const outdated of ["har Microsoft Azure enerett", "bare tilgjengelig gjennom Azure", "ikke tilgjengelig hos andre skyleverandører",
      "965 milliarder", "380 milliarder dollar", "krever innlogging"]) {
      expect(openai, outdated).not.toContain(outdated);
    }
    const nvidia = raw("nvidia-vs-amd");
    for (const fact of ["115,8 milliarder", "13,4 milliarder", "612 010 222 138", "122 277 654 784", "1,28 prosent", "1,30 prosent",
      "Rapporterte regnskapstall", "Selskapenes egne ytelsespåstander", "Uavhengige benchmarkresultater", "https://www.nbim.no/no/beholdningene/"]) {
      expect(nvidia, fact).toContain(fact);
    }
    expect(nvidia).not.toContain("kjøper sjelden");
    const chatgpt = raw("chatgpt-vs-claude");
    for (const fact of ["ChatGPT for enkeltpersoner", "OpenAI API", "Claude for forbrukere", "Claude for Work og Anthropic API",
      "sikkerhetsklassifikatorer", "Bedriftsavtaler", "https://developers.openai.com/api/docs/guides/your-data"]) {
      expect(chatgpt, fact).toContain(fact);
    }
    for (const outdated of ["krever innlogging", "slått på som standard"]) expect(chatgpt).not.toContain(outdated);
  });
});

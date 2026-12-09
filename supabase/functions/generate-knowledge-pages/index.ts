// Auto-generate "What is X?" evergreen pages from topics with >=5 articles.
// Uses Lovable AI Gateway. Idempotent: skips topics that already have a knowledge_page.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireAdmin, unauthorized } from "../_shared/admin-auth.ts";
import { generationEnabled, GENERATED_PAGE_PUBLISHED, GENERATION_DISABLED_BODY } from "../_shared/generation-gate.ts";
import { evergreenGuard, logGuard, type GuardResult, type TitleEntry } from "../_shared/evergreen-guard.ts";
import { DbClient, errMsg } from "../_shared/db.ts";
import { contractBody, HTTP_STATUS_FOR_OUTCOME, parseOpportunityRef, type GeneratorOutcome, type OpportunityRef } from "../_shared/opportunity-contract.ts";

type TopicRow = { id: string; slug: string; name: string; description: string | null; category_hint: string | null; article_count: number };
type FaqItem = { q: string; a: string };
type KnowledgeOutput = {
  title: string; summary: string; content: string;
  key_takeaways?: string[]; faq?: FaqItem[];
  meta_title: string; meta_description: string;
};

const MODEL = "google/gemini-3-flash-preview";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[æå]/g, "a").replace(/ø/g, "o")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function aiJson<T>(prompt: string, key: string): Promise<T> {
  const res = await fetch(GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Du er en nøktern norsk fagjournalist for Markettrends.no. Skriv objektivt og faktabasert på norsk bokmål. Returner kun gyldig JSON." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content) as T;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  const key = Deno.env.get("LOVABLE_API_KEY")!;
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  ) as unknown as DbClient;

  let opp: OpportunityRef | null = null;
  const reply = (outcome: GeneratorOutcome, extra: Record<string, unknown> = {}) =>
    new Response(JSON.stringify(contractBody(opp!, outcome, extra)), {
      status: HTTP_STATUS_FOR_OUTCOME[outcome], headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json().catch(() => ({}));

    // A request from orchestrate-content names one opportunity. It is then the
    // only subject considered, at most one page is written, and the reply echoes
    // both ids with a single outcome (see _shared/opportunity-contract.ts).
    const parsedRef = parseOpportunityRef(body.opportunity);
    if (parsedRef === "invalid") {
      return new Response(JSON.stringify({ ok: false, error: "invalid opportunity reference" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    opp = parsedRef;
    if (opp && !opp.topic_id) return reply("unsupported", { reason: "knowledge pages are generated for topics only" });
    const limit = opp ? 1 : Math.min(Number(body.limit) || 5, 20);

    let topicQuery = supabase
      .from("topics")
      .select("id, slug, name, description, category_hint, article_count")
      .gte("article_count", 5);
    if (opp?.topic_id) topicQuery = topicQuery.eq("id", opp.topic_id);
    const { data: topicData, error: topicError } = await topicQuery
      .order("trending_score", { ascending: false })
      .limit(50);
    if (topicError) throw new Error(`read topics: ${topicError.message}`);
    const topics = (topicData || []) as unknown as TopicRow[];

    if (!topics.length) {
      if (opp) return reply("not_applicable", { reason: "topic has fewer than 5 articles or does not exist" });
      return new Response(JSON.stringify({ generated: 0, message: "No eligible topics" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: existingData, error: existingError } = await supabase
      .from("knowledge_pages").select("topic_id").not("topic_id", "is", null);
    if (existingError) throw new Error(`read knowledge_pages: ${existingError.message}`);
    const done = new Set(((existingData || []) as { topic_id: string | null }[]).map((e) => e.topic_id));

    const dryRun = body.dry_run === true;
    // Server-side switch: without it no guard log, AI call or page write happens.
    const generationOn = generationEnabled();
    if (!dryRun && !generationOn) {
      if (opp) return reply("unsupported", { reason: GENERATION_DISABLED_BODY.error, generation_disabled: true });
      return new Response(JSON.stringify(GENERATION_DISABLED_BODY), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const allowUpdate = body.allow_update === true;
    const cache: { titles?: TitleEntry[] } = {};
    const verdicts: (GuardResult & { slug: string })[] = [];
    const pending: TopicRow[] = [];
    const scan = topics.filter((t) => dryRun || !done.has(t.id)).slice(0, dryRun ? Math.min(Number(body.limit) || 10, 20) : limit * 3);
    for (const t of scan) {
      const slug = `hva-er-${slugify(t.name)}`;
      const input = { type: "knowledge" as const, slug, title: `Hva er ${t.name}?`, text: `${t.name}. ${t.description || ""}`, topics: [t.slug] };
      const r = await evergreenGuard(supabase, key, input, { allowUpdate, cache, noAI: !generationOn });
      verdicts.push({ slug, ...r });
      if (!dryRun && r.decision !== "CREATE_NEW" && !(r.decision === "UPDATE_EXISTING" && allowUpdate)) await logGuard(supabase, input, r, "blocked-pre-generation");
      if (r.decision === "CREATE_NEW" || (r.decision === "UPDATE_EXISTING" && allowUpdate && r.match?.ref === slug)) pending.push(t);
    }
    if (dryRun) {
      return new Response(JSON.stringify({ dry_run: true, verdicts }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (opp && !pending.length) {
      const v = verdicts[0];
      return reply("blocked", {
        reason: v ? `${v.decision}: ${v.reason}` : "a knowledge page already exists for this topic",
        decision: v?.decision ?? "SKIP_DUPLICATE",
      });
    }
    let generated = 0, errors = 0;
    let lastSlug: string | null = null, lastError: string | null = null;

    for (const t of pending.slice(0, limit)) {
      try {
        const prompt = `Skriv en evergreen kunnskapsside om "${t.name}" på norsk for et finans/tech-publikum.
${t.description ? `Kort kontekst: ${t.description}` : ""}
Returner JSON med feltene:
{
 "title": "Hva er ${t.name}? (norsk vinkling)",
 "summary": "2-3 setninger ingress",
 "content": "Markdown-artikkel ~600-900 ord med seksjoner: ## Hva er det?, ## Hvordan fungerer det?, ## Hvorfor er det viktig?, ## Risiko og begrensninger, ## Norsk kontekst",
 "key_takeaways": ["punkt 1","punkt 2","punkt 3","punkt 4","punkt 5"],
 "faq": [{"q":"...","a":"..."}, {"q":"...","a":"..."}, {"q":"...","a":"..."}, {"q":"...","a":"..."}, {"q":"...","a":"..."}],
 "meta_title": "<=60 tegn",
 "meta_description": "<=160 tegn"
}`;
        const out = await aiJson<KnowledgeOutput>(prompt, key);
        const slug = `hva-er-${slugify(t.name)}`;
        const schema = {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: (out.faq || []).map((f) => ({
            "@type": "Question", name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        };
        const { error: writeError } = await supabase.from("knowledge_pages").upsert({
          slug, title: out.title, category: t.category_hint || "kunnskap",
          topic_id: t.id, content: out.content, summary: out.summary,
          faq_json: out.faq || [], key_takeaways_json: out.key_takeaways || [],
          schema_json: schema, meta_title: out.meta_title, meta_description: out.meta_description,
          canonical_url: `https://marketrends.no/knowledge/${slug}`,
          published: GENERATED_PAGE_PUBLISHED,
        }, { onConflict: "slug" });
        // A page only counts as generated once the database confirmed the write.
        if (writeError) throw new Error(`write knowledge_pages: ${writeError.message}`);
        generated++;
        lastSlug = slug;
        if (!opp) await new Promise((r) => setTimeout(r, 3000));
      } catch (e) {
        console.error("topic", t.slug, e);
        errors++;
        lastError = errMsg(e);
      }
    }

    if (opp) {
      return generated === 1 && lastSlug
        ? reply("completed", { slug: lastSlug, generated })
        : reply("failed", { error: lastError ?? "nothing was generated" });
    }

    return new Response(JSON.stringify({ generated, errors, eligible: topics.length, pending: pending.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    if (opp) return reply("failed", { error: errMsg(e) });
    return new Response(JSON.stringify({ error: errMsg(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// Generate how-to guides from a curated topic list.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireAdmin, unauthorized } from "../_shared/admin-auth.ts";
import { contractBody, HTTP_STATUS_FOR_OUTCOME, parseOpportunityRef } from "../_shared/opportunity-contract.ts";
import { generationEnabled, GENERATED_PAGE_PUBLISHED, GENERATION_DISABLED_BODY } from "../_shared/generation-gate.ts";
import { evergreenGuard, logGuard, type GuardResult, type TitleEntry } from "../_shared/evergreen-guard.ts";
import { DbClient, errMsg } from "../_shared/db.ts";

type GuideOutput = {
  summary: string; content: string;
  steps?: { title: string; description: string }[];
  faq?: { q: string; a: string }[];
  resources?: { title: string; note: string }[];
  estimated_read_time?: number;
  meta_title: string; meta_description: string;
};
type SeedGuide = { title: string; category: string; difficulty: string; slug: string };

const MODEL = "google/gemini-3-flash-preview";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[æå]/g, "a").replace(/ø/g, "o")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const SEED_GUIDES: { title: string; category: string; difficulty: string }[] = [
  { title: "Slik starter du en startup i Norge", category: "entreprenørskap", difficulty: "beginner" },
  { title: "Slik lanserer du en SaaS", category: "saas", difficulty: "intermediate" },
  { title: "Slik investerer du i indeksfond", category: "investering", difficulty: "beginner" },
  { title: "Slik bygger du en AI-bedrift", category: "ai", difficulty: "intermediate" },
  { title: "Slik validerer du en forretningsidé", category: "entreprenørskap", difficulty: "beginner" },
  { title: "Slik bruker du AI til markedsføring", category: "ai", difficulty: "beginner" },
  { title: "Slik skaper du passiv inntekt på nett", category: "online-business", difficulty: "intermediate" },
  { title: "Slik kommer du i gang med kryptovaluta i Norge", category: "krypto", difficulty: "beginner" },
  { title: "Slik bygger du en investeringsportefølje", category: "investering", difficulty: "intermediate" },
  { title: "Slik regner du ut SaaS-verdsettelse", category: "saas", difficulty: "advanced" },
];

async function aiJson<T>(prompt: string, key: string): Promise<T> {
  const res = await fetch(GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Du er en norsk fagjournalist. Skriv konkret, faktabasert og objektivt. Returner JSON." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}: ${await res.text()}`);
  return JSON.parse((await res.json()).choices[0].message.content) as T;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  const key = Deno.env.get("LOVABLE_API_KEY")!;
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!) as unknown as DbClient;

  try {
    const body = await req.json().catch(() => ({}));

    // This generator works from a fixed seed list and cannot write a page for a
    // given opportunity. A targeted request is refused before anything runs, so
    // it can never produce an unrelated page on the opportunity's behalf.
    const opp = parseOpportunityRef(body.opportunity);
    if (opp === "invalid") {
      return new Response(JSON.stringify({ ok: false, error: "invalid opportunity reference" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (opp) {
      return new Response(JSON.stringify(contractBody(opp, "unsupported", { reason: "guide generator cannot target an opportunity" })), {
        status: HTTP_STATUS_FOR_OUTCOME.unsupported, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const limit = Math.min(Number(body.limit) || 3, 10);

    const dryRun = body.dry_run === true;
    // Server-side switch: without it no guard log, AI call or page write happens.
    const generationOn = generationEnabled();
    if (!dryRun && !generationOn) {
      return new Response(JSON.stringify(GENERATION_DISABLED_BODY), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const allowUpdate = body.allow_update === true;
    const cache: { titles?: TitleEntry[] } = {};
    const verdicts: (GuardResult & { slug: string })[] = [];
    const pending: SeedGuide[] = [];
    for (const g of SEED_GUIDES.map(g => ({ ...g, slug: slugify(g.title) }))) {
      const input = { type: "guide" as const, slug: g.slug, title: g.title, text: `${g.title}. Kategori: ${g.category}.`, topics: [g.category] };
      const r = await evergreenGuard(supabase, key, input, { allowUpdate, cache, noAI: !generationOn });
      verdicts.push({ slug: g.slug, ...r });
      if (!dryRun && r.decision !== "CREATE_NEW" && !(r.decision === "UPDATE_EXISTING" && allowUpdate)) await logGuard(supabase, input, r, "blocked-pre-generation");
      if (r.decision === "CREATE_NEW" || (r.decision === "UPDATE_EXISTING" && allowUpdate && r.match?.ref === g.slug)) pending.push(g);
    }
    if (dryRun) {
      return new Response(JSON.stringify({ dry_run: true, verdicts }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let generated = 0, errors = 0;
    for (const g of pending.slice(0, limit)) {
      try {
        const prompt = `Skriv en how-to guide "${g.title}" på norsk for ${g.category}-lesere (vanskelighet: ${g.difficulty}).
Returner JSON:
{
 "summary": "2-3 setninger ingress",
 "content": "Markdown ~800-1000 ord med innledning og 6-10 nummererte steg",
 "steps": [{"title":"Steg 1: ...","description":"..."}, ...],
 "faq": [{"q":"...","a":"..."}, {"q":"...","a":"..."}, {"q":"...","a":"..."}, {"q":"...","a":"..."}],
 "resources": [{"title":"...","note":"..."}, {"title":"...","note":"..."}],
 "estimated_read_time": 7,
 "meta_title": "<=60 tegn",
 "meta_description": "<=160 tegn"
}`;
        const out = await aiJson<GuideOutput>(prompt, key);
        const { error: writeError } = await supabase.from("guides").upsert({
          slug: g.slug, title: g.title, category: g.category, difficulty: g.difficulty,
          content: out.content, summary: out.summary,
          steps_json: out.steps || [], faq_json: out.faq || [], resources_json: out.resources || [],
          estimated_read_time: out.estimated_read_time || 7,
          meta_title: out.meta_title, meta_description: out.meta_description,
          published: GENERATED_PAGE_PUBLISHED,
        }, { onConflict: "slug" });
        // A page only counts as generated once the database confirmed the write.
        if (writeError) throw new Error(`write guides: ${writeError.message}`);
        generated++;
        await new Promise((r) => setTimeout(r, 3000));
      } catch (e) {
        console.error("guide", g.slug, e); errors++;
      }
    }

    return new Response(JSON.stringify({ generated, errors, pending: pending.length, verdicts }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: errMsg(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

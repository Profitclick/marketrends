// Compute editorial opportunities from existing topic/entity signals.
// Upserts rows in public.opportunities and recommends a content type.
// Scoring and provenance rules live in ./scoring.ts.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireAdmin, unauthorized } from "../_shared/admin-auth.ts";
import { must, mustOk } from "../_shared/must.ts";
import {
  mergeWithExisting, scoreCandidate, slugCovers, visibilityByContentId,
  type Candidate, type ExistingRow,
} from "./scoring.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dry_run === true;

    // Every read must succeed before anything is written.
    const [topicsRes, entitiesRes, knowledgeRes, guidesRes, comparisonsRes, signalsRes, existingRes] = await Promise.all([
      supabase.from("topics")
        .select("id,name,slug,category_hint,trending_score,velocity_score,momentum_score,articles_last_7d,articles_last_30d")
        .order("trending_score", { ascending: false }).limit(60),
      supabase.from("entities")
        .select("id,name,slug,type,trending_score,velocity_score,momentum_score,mentions_last_7d,mentions_last_30d")
        .order("trending_score", { ascending: false }).limit(60),
      supabase.from("knowledge_pages").select("topic_id,entity_id,slug").limit(1000),
      supabase.from("guides").select("slug").limit(1000),
      supabase.from("comparison_pages").select("slug,entity_a_id,entity_b_id").limit(1000),
      supabase.from("search_performance_signals").select("canonical_url,mapping,metrics")
        .in("content_type", ["topic", "entity"]).limit(1000),
      supabase.from("opportunities").select("id,source,topic_id,entity_id,status,notes,created_at,metadata").limit(2000),
    ]);
    const topics = must(topicsRes, "read topics");
    const entities = must(entitiesRes, "read entities");
    const knowledge = must(knowledgeRes, "read knowledge_pages");
    const guides = must(guidesRes, "read guides");
    const comparisons = must(comparisonsRes, "read comparison_pages");
    const visibility = visibilityByContentId(must(signalsRes, "read search_performance_signals"));
    const existing = must(existingRes, "read opportunities") as ExistingRow[];

    const knowledgeIds = new Set<string>();
    for (const k of knowledge) {
      if (k.topic_id) knowledgeIds.add(k.topic_id);
      if (k.entity_id) knowledgeIds.add(k.entity_id);
    }
    const guideSlugs = guides.map((g) => g.slug as string);
    const comparisonSlugs = comparisons.map((c) => c.slug as string);
    const comparedEntityIds = new Set<string>();
    for (const c of comparisons) {
      if (c.entity_a_id) comparedEntityIds.add(c.entity_a_id);
      if (c.entity_b_id) comparedEntityIds.add(c.entity_b_id);
    }

    const observedAt = new Date().toISOString();
    const candidates: Candidate[] = [
      ...topics.map((t): Candidate => ({
        kind: "topic", id: t.id, name: t.name, slug: t.slug, classification: t.category_hint,
        trending_score: t.trending_score, velocity_score: t.velocity_score, momentum_score: t.momentum_score,
        items_last_7d: t.articles_last_7d, items_last_30d: t.articles_last_30d,
        hasKnowledge: knowledgeIds.has(t.id),
        hasGuide: slugCovers(guideSlugs, t.slug),
        hasComparison: slugCovers(comparisonSlugs, t.slug),
        visibility: visibility.get(t.id) ?? null,
      })),
      ...entities.map((e): Candidate => ({
        kind: "entity", id: e.id, name: e.name, slug: e.slug, classification: e.type,
        trending_score: e.trending_score, velocity_score: e.velocity_score, momentum_score: e.momentum_score,
        items_last_7d: e.mentions_last_7d, items_last_30d: e.mentions_last_30d,
        hasKnowledge: knowledgeIds.has(e.id),
        hasGuide: slugCovers(guideSlugs, e.slug),
        hasComparison: comparedEntityIds.has(e.id) || slugCovers(comparisonSlugs, e.slug),
        visibility: visibility.get(e.id) ?? null,
      })),
    ];

    const scored = candidates.map((c) => scoreCandidate(c, observedAt));
    const merged = mergeWithExisting(scored, existing, observedAt, () => crypto.randomUUID());
    const summary = {
      topics: topics.length, entities: entities.length,
      created: merged.created, updated: merged.updated, not_refreshed: merged.notRefreshed,
      with_first_party_visibility: scored.filter((s) => s.metadata.score.evidence_level !== "internal_only").length,
      search_demand: "unknown",
    };

    if (dryRun) return json({ ok: true, dry_run: true, ...summary });

    // One statement: either every row is written or none is. Nothing is deleted,
    // so a failure here leaves the previous backlog intact.
    if (merged.rows.length) {
      mustOk(await supabase.from("opportunities").upsert(merged.rows, { onConflict: "id" }), "upsert opportunities");
    }

    return json({ ok: true, opportunities: merged.rows.length, ...summary });
  } catch (e) {
    console.error("compute-opportunities failed", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

// Recompute topic stats: counts, freshness window, trending score, hero/explainer
// picks, and rebuild the topic_relations graph (Jaccard on shared articles + entities).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireAdmin, unauthorized } from "../_shared/admin-auth.ts";
import { normalizeBoundedIds, refreshTopicStats } from "../_shared/topic-stats.ts";
import { computeTopicStats, type TopicStatsRelation } from "../_shared/topic-stats-core.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let body: Record<string, unknown> = {};
    if (req.method !== "GET") {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }

    const boundedRequested =
      Object.prototype.hasOwnProperty.call(body, "topic_ids") ||
      Object.prototype.hasOwnProperty.call(body, "article_ids");

    if (boundedRequested) {
      const topicIds = normalizeBoundedIds(body.topic_ids, "topic_ids");
      const articleIds = normalizeBoundedIds(body.article_ids, "article_ids");
      const affectedTopicIds = new Set(topicIds);

      if (articleIds.length) {
        const { data: rows, error: rowsError } = await supabase
          .from("article_topics")
          .select("topic_id")
          .in("article_id", articleIds);
        if (rowsError) throw rowsError;
        for (const row of rows || []) affectedTopicIds.add(row.topic_id);
      }

      const { updated } = await refreshTopicStats(supabase, [...affectedTopicIds]);
      return new Response(JSON.stringify({
        ok: true,
        mode: "bounded",
        topics_updated: updated,
        requested_topic_ids: topicIds.length,
        requested_article_ids: articleIds.length,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Full rebuild: the stored fields come from the same calculation as the bounded refresh.
    const now = Date.now();
    const { data: topics, error: topicsError } = await supabase
      .from("topics")
      .select("id, name, meta_title, meta_description");
    if (topicsError) throw topicsError;
    let updated = 0;

    // Build per-topic article sets for relations later
    const topicArticleSets = new Map<string, Set<string>>();

    for (const t of topics || []) {
      const { data: rows, error: rowsError } = await supabase
        .from("article_topics")
        .select("relevance_score, articles!inner(id, created_at, published, article_type)")
        .eq("topic_id", t.id);
      if (rowsError) throw rowsError;

      const relations = (rows || []) as unknown as TopicStatsRelation[];
      topicArticleSets.set(
        t.id,
        new Set(relations.filter((r) => r.articles?.published).map((r) => r.articles!.id)),
      );

      const { error: updateError } = await supabase
        .from("topics")
        .update(computeTopicStats(t, relations, now))
        .eq("id", t.id);
      if (updateError) throw updateError;
      updated++;
    }

    // Update entity mention_count
    const { data: ents } = await supabase.from("entities").select("id");
    for (const e of ents || []) {
      const { count } = await supabase
        .from("article_entities").select("*", { count: "exact", head: true }).eq("entity_id", e.id);
      await supabase.from("entities").update({ mention_count: count || 0 }).eq("id", e.id);
    }

    // Rebuild topic_relations via Jaccard on shared articles + shared entities
    // Fetch entity sets per topic (entities that appear in topic's articles)
    const topicEntitySets = new Map<string, Set<string>>();
    for (const [topicId, articleSet] of topicArticleSets) {
      if (!articleSet.size) { topicEntitySets.set(topicId, new Set()); continue; }
      const { data: ae } = await supabase
        .from("article_entities").select("entity_id").in("article_id", [...articleSet]);
      topicEntitySets.set(topicId, new Set((ae || []).map((r: any) => r.entity_id)));
    }

    await supabase.from("topic_relations").delete().neq("topic_id", "00000000-0000-0000-0000-000000000000");

    const ids = [...topicArticleSets.keys()];
    const rels: { topic_id: string; related_topic_id: string; score: number }[] = [];
    for (const a of ids) {
      const aArts = topicArticleSets.get(a)!;
      const aEnts = topicEntitySets.get(a)!;
      if (!aArts.size) continue;
      const scored: { id: string; score: number }[] = [];
      for (const b of ids) {
        if (b === a) continue;
        const bArts = topicArticleSets.get(b)!;
        const bEnts = topicEntitySets.get(b)!;
        if (!bArts.size) continue;
        let sharedA = 0; for (const x of aArts) if (bArts.has(x)) sharedA++;
        let sharedE = 0; for (const x of aEnts) if (bEnts.has(x)) sharedE++;
        const unionA = aArts.size + bArts.size - sharedA;
        const unionE = (aEnts.size + bEnts.size - sharedE) || 1;
        const score = (sharedA / Math.max(1, unionA)) * 0.6 + (sharedE / unionE) * 0.4;
        if (score > 0) scored.push({ id: b, score });
      }
      scored.sort((x, y) => y.score - x.score);
      for (const r of scored.slice(0, 8)) {
        rels.push({ topic_id: a, related_topic_id: r.id, score: r.score });
      }
    }
    if (rels.length) {
      // Insert in chunks
      for (let i = 0; i < rels.length; i += 500) {
        await supabase.from("topic_relations").insert(rels.slice(i, i + 500));
      }
    }

    return new Response(JSON.stringify({ ok: true, topics_updated: updated, relations: rels.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

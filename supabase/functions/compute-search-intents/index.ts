// Compute the search-intent backlog from topics and entities.
// Signals: authority, opportunity, internal activity, momentum, template intent and
// coverage against the whole archive (articles, knowledge pages, guides, comparisons,
// existing intents). "demand_score" is an internal activity signal, not measured search
// demand; its basis is recorded in meta. Idempotent per target_slug. Duplicates are
// stored as `skipped` with duplicate_of. Published, running, queued and failed intents
// are never rewritten. Coverage rules live in ./coverage.ts.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireAdmin, unauthorized } from "../_shared/admin-auth.ts";
import { fetchAllPages, must, mustOk } from "../_shared/must.ts";
import {
  buildCoverageIndex, clamp, coverageFor, selectWritable, slugify,
  type EvergreenRef, type IntentRef,
} from "./coverage.ts";

type Template = {
  id: string;
  pattern: (name: string, other?: string) => string;
  intent: "informational" | "commercial" | "transactional" | "comparison";
  slug: (name: string, other?: string) => string;
  isPillar?: boolean;
  needsOther?: boolean;
  commercialBias?: number;
};

const TEMPLATES: Template[] = [
  { id: "pillar", pattern: (n) => `${n}`, intent: "informational", slug: (n) => `${slugify(n)}`, isPillar: true },
  { id: "hva-er", pattern: (n) => `Hva er ${n}`, intent: "informational", slug: (n) => `hva-er-${slugify(n)}` },
  { id: "hvordan-fungerer", pattern: (n) => `Hvordan fungerer ${n}`, intent: "informational", slug: (n) => `hvordan-fungerer-${slugify(n)}` },
  { id: "hvordan-starte", pattern: (n) => `Hvordan starte med ${n}`, intent: "transactional", slug: (n) => `hvordan-starte-med-${slugify(n)}`, commercialBias: 8 },
  { id: "guide", pattern: (n) => `Guide til ${n}`, intent: "informational", slug: (n) => `guide-til-${slugify(n)}` },
  { id: "beste", pattern: (n) => `Beste ${n} 2026`, intent: "commercial", slug: (n) => `beste-${slugify(n)}`, commercialBias: 14 },
  { id: "alternativer", pattern: (n) => `Alternativer til ${n}`, intent: "commercial", slug: (n) => `alternativer-til-${slugify(n)}`, commercialBias: 10 },
  { id: "fordeler-ulemper", pattern: (n) => `Fordeler og ulemper med ${n}`, intent: "informational", slug: (n) => `fordeler-og-ulemper-med-${slugify(n)}` },
  { id: "vanlige-feil", pattern: (n) => `Vanlige feil med ${n}`, intent: "informational", slug: (n) => `vanlige-feil-med-${slugify(n)}` },
  { id: "vs", pattern: (n, o) => `${n} vs ${o}`, intent: "comparison", slug: (n, o) => `${slugify(n)}-vs-${slugify(o || "")}`, needsOther: true, commercialBias: 6 },
];

function priorityScore(args: {
  authority: number;    // 0-100 from topic/entity authority
  opportunity: number;  // 0-100 from opportunities table (if any)
  demand: number;       // 0-100 derived
  commercial: number;   // 0-100 derived
  momentum: number;     // 0-100 derived
  coverage: number;     // 0-100 (higher = less need)
  pillarBonus: number;
}): number {
  const gap = 100 - args.coverage;
  return clamp(
    args.demand * 0.22 +
    (100 - args.coverage) * 0.20 +  // coverage gap = biggest driver
    args.authority * 0.15 +
    args.opportunity * 0.15 +
    args.commercial * 0.12 +
    args.momentum * 0.10 +
    Math.min(gap, 100) * 0.03 +
    args.pillarBonus,
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const body = await req.json().catch(() => ({}));
    const topicLimit = Math.min(Number(body.topicLimit) || 40, 100);
    const entityLimit = Math.min(Number(body.entityLimit) || 40, 100);

    const dryRun = body?.dry_run === true;

    // Every read must succeed before anything is scored or written.
    const [topicsRes, entitiesRes, oppsRes, seedsRes] = await Promise.all([
      supabase.from("topics")
        .select("id,name,slug,category_hint,trending_score,velocity_score,momentum_score,articles_last_7d,articles_last_30d,article_count,authority_score")
        .order("trending_score", { ascending: false }).limit(topicLimit),
      supabase.from("entities")
        .select("id,name,slug,type,trending_score,velocity_score,momentum_score,mentions_last_7d,mentions_last_30d,authority_score")
        .order("trending_score", { ascending: false }).limit(entityLimit),
      supabase.from("opportunities").select("topic_id,entity_id,opportunity_score").limit(2000),
      supabase.from("cluster_seed_nodes").select("cluster_slug,node_id").limit(2000),
    ]);
    const topics = must(topicsRes, "read topics");
    const entities = must(entitiesRes, "read entities");
    const opps = must(oppsRes, "read opportunities");
    const seeds = must(seedsRes, "read cluster_seed_nodes");

    // Whole archive, read once in bounded pages (titles and slugs only).
    const [articleRows, knowledge, guides, comparisons, intents] = await Promise.all([
      fetchAllPages<{ title: string | null }>((from, to) =>
        supabase.from("articles").select("title").eq("published", true).order("id").range(from, to), "read articles"),
      fetchAllPages<{ slug: string; title: string }>((from, to) =>
        supabase.from("knowledge_pages").select("slug,title").order("id").range(from, to), "read knowledge_pages"),
      fetchAllPages<{ slug: string; title: string }>((from, to) =>
        supabase.from("guides").select("slug,title").order("id").range(from, to), "read guides"),
      fetchAllPages<{ slug: string; title: string }>((from, to) =>
        supabase.from("comparison_pages").select("slug,title").order("id").range(from, to), "read comparison_pages"),
      fetchAllPages<IntentRef>((from, to) =>
        supabase.from("search_intents").select("target_slug,keyword,content_status").order("id").range(from, to), "read search_intents"),
    ]);

    const evergreen: EvergreenRef[] = [
      ...knowledge.map((r) => ({ type: "knowledge" as const, slug: r.slug, title: r.title })),
      ...guides.map((r) => ({ type: "guide" as const, slug: r.slug, title: r.title })),
      ...comparisons.map((r) => ({ type: "comparison" as const, slug: r.slug, title: r.title })),
    ];
    const index = buildCoverageIndex({
      articleTitles: articleRows.map((a) => a.title || ""), evergreen, intents,
    });

    const oppByTopic = new Map<string, number>();
    const oppByEntity = new Map<string, number>();
    for (const o of opps) {
      if (o.topic_id) oppByTopic.set(o.topic_id, Math.max(oppByTopic.get(o.topic_id) || 0, Number(o.opportunity_score || 0)));
      if (o.entity_id) oppByEntity.set(o.entity_id, Math.max(oppByEntity.get(o.entity_id) || 0, Number(o.opportunity_score || 0)));
    }

    // Canonical cluster membership of a topic or entity comes from the seed
    // registry, never from the editorial category.
    const clustersByNode = new Map<string, string[]>();
    for (const s of seeds) {
      const list = clustersByNode.get(s.node_id);
      if (list) { if (!list.includes(s.cluster_slug)) list.push(s.cluster_slug); }
      else clustersByNode.set(s.node_id, [s.cluster_slug]);
    }

    const rows: any[] = [];

    const buildRow = (opts: {
      tpl: Template; name: string; other?: string; cluster: string;
      topicId?: string; entityId?: string; secondaryId?: string;
      authority: number; opportunity: number; demand: number;
      momentum: number; source: string; extraMeta?: any;
    }) => {
      const { tpl } = opts;
      const keyword = tpl.pattern(opts.name, opts.other);
      const target_slug = tpl.slug(opts.name, opts.other);
      const commercial = clamp((tpl.commercialBias || 0) * 6 + (tpl.intent === "commercial" ? 40 : tpl.intent === "transactional" ? 30 : tpl.intent === "comparison" ? 25 : 10));
      const { coverage, duplicate, best_article_match } = coverageFor(keyword, target_slug, index);
      const pillarBonus = tpl.isPillar ? 12 : 0;
      const priority = priorityScore({
        authority: opts.authority, opportunity: opts.opportunity,
        demand: opts.demand, commercial, momentum: opts.momentum,
        coverage, pillarBonus,
      });
      return {
        keyword,
        intent_type: tpl.intent,
        template: tpl.id,
        search_cluster: opts.cluster,
        topic_id: opts.topicId || null,
        entity_id: opts.entityId || null,
        secondary_entity_id: opts.secondaryId || null,
        priority_score: priority,
        demand_score: opts.demand,
        commercial_score: commercial,
        coverage_score: coverage,
        content_status: duplicate ? "skipped" : "pending",
        target_slug,
        is_pillar: !!tpl.isPillar,
        duplicate_of: duplicate || null,
        meta: {
          source: opts.source,
          ...opts.extraMeta,
          canonical_clusters: clustersByNode.get(opts.topicId || opts.entityId || "") ?? [],
          demand_basis: "internal_signal",
          measured_search_demand: "unknown",
          commercial_basis: "template_prior",
          coverage_basis: { archive_articles: index.articleCount, best_article_match },
        },
      };
    };

    for (const t of topics) {
      const authority = clamp(Number(t.authority_score || 0));
      const opportunity = clamp(oppByTopic.get(t.id) || 0);
      const demand = clamp(
        Number(t.trending_score || 0) * 0.8 +
        Number(t.velocity_score || 0) * 4 +
        Number(t.articles_last_7d || 0) * 3,
      );
      const momentum = clamp(Number(t.momentum_score || 0) * 10);
      for (const tpl of TEMPLATES) {
        if (tpl.needsOther) continue;
        rows.push(buildRow({
          tpl, name: t.name, cluster: t.slug, topicId: t.id,
          authority, opportunity, demand, momentum, source: "topic",
          extraMeta: { topic_slug: t.slug, category_hint: t.category_hint },
        }));
      }
    }

    const byType = new Map<string, any[]>();
    for (const e of entities) {
      const t = e.type || "other";
      if (!byType.has(t)) byType.set(t, []);
      byType.get(t)!.push(e);
    }

    for (const e of entities) {
      const authority = clamp(Number(e.authority_score || 0));
      const opportunity = clamp(oppByEntity.get(e.id) || 0);
      const demand = clamp(
        Number(e.trending_score || 0) * 0.8 +
        Number(e.velocity_score || 0) * 4 +
        Number(e.mentions_last_7d || 0) * 2,
      );
      const momentum = clamp(Number(e.momentum_score || 0) * 10);
      for (const tpl of TEMPLATES) {
        if (tpl.needsOther) continue;
        rows.push(buildRow({
          tpl, name: e.name, cluster: e.slug, entityId: e.id,
          authority, opportunity, demand, momentum, source: "entity",
          extraMeta: { entity_slug: e.slug, entity_type: e.type },
        }));
      }
      const peers = (byType.get(e.type || "other") || []).filter((p) => p.id !== e.id).slice(0, 2);
      for (const p of peers) {
        const tpl = TEMPLATES.find((x) => x.id === "vs")!;
        rows.push(buildRow({
          tpl, name: e.name, other: p.name, cluster: e.slug,
          entityId: e.id, secondaryId: p.id,
          authority, opportunity, demand, momentum, source: "entity-pair",
          extraMeta: { a: e.slug, b: p.slug, entity_type: e.type },
        }));
      }
    }

    // Dedupe by target_slug (keep highest priority)
    const seen = new Map<string, any>();
    for (const r of rows) {
      if (!r.target_slug) continue;
      const prev = seen.get(r.target_slug);
      if (!prev || r.priority_score > prev.priority_score) seen.set(r.target_slug, r);
    }
    const unique = Array.from(seen.values());

    // Stored intents that are published, running, queued or failed are left exactly as they are.
    const { writable, preserved } = selectWritable(unique, index);
    const skipped = writable.filter((r) => r.content_status === "skipped").length;
    const summary = {
      topics: topics.length, entities: entities.length,
      archive_articles: index.articleCount, archive_evergreen: evergreen.length, stored_intents: intents.length,
      unique: unique.length, writable: writable.length, preserved: preserved.length, skipped,
      demand_basis: "internal_signal",
    };

    if (dryRun) return json({ ok: true, dry_run: true, ...summary });

    let upserts = 0;
    for (let i = 0; i < writable.length; i += 100) {
      const slice = writable.slice(i, i + 100);
      mustOk(
        await supabase.from("search_intents").upsert(slice, { onConflict: "target_slug", ignoreDuplicates: false }),
        `upsert search_intents (after ${upserts} rows written)`,
      );
      upserts += slice.length;
    }

    // Link supporting intents to their pillar
    const pillars = must(
      await supabase.from("search_intents").select("id, search_cluster").eq("is_pillar", true).limit(2000),
      "read pillars",
    );
    const pillarMap = new Map(pillars.map((p: any) => [p.search_cluster, p.id]));
    for (const [cluster, pid] of pillarMap) {
      mustOk(
        await supabase.from("search_intents")
          .update({ pillar_intent_id: pid })
          .eq("search_cluster", cluster)
          .eq("is_pillar", false)
          .is("pillar_intent_id", null),
        "link pillar",
      );
    }

    return json({ ok: true, upserts, pillars: pillarMap.size, ...summary });
  } catch (e) {
    console.error("compute-search-intents failed", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

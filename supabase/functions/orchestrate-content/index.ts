// Manual content orchestrator. Reads the top "new" opportunities and, only when
// asked to execute, sends each one to the generator that can target it.
// Defaults to a dry run: nothing is written and no generator is called unless
// the request body says { "dry_run": false }. Not scheduled; admin-triggered only.
// State rules live in ./dispatch.ts.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireAdmin, unauthorized, internalHeaders } from "../_shared/admin-auth.ts";
import { startRun, finishRun, lockedResponse } from "../_shared/run-lock.ts";
import { must, mustOk } from "../_shared/must.ts";
import { generationEnabled, GENERATION_DISABLED_BODY } from "../_shared/generation-gate.ts";
import { runDispatch, STATUS_FOR_STATE, type DispatchDeps, type Opportunity } from "./dispatch.ts";

const MAX_PER_RUN = 3;
const GENERATOR_TIMEOUT_MS = 120_000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const gate = await requireAdmin(req);
  if (!gate.ok) return unauthorized(corsHeaders);
  // deno-lint-ignore no-explicit-any
  const supabase = gate.supabase as any;
  const base = Deno.env.get("SUPABASE_URL")!;

  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dry_run !== false;

  const deps: DispatchDeps = {
    async listCandidates(limit) {
      return must(
        await supabase.from("opportunities")
          .select("id,keyword,topic_id,entity_id,category,recommended_content_type,opportunity_score,metadata")
          .eq("status", "new")
          .eq("recommended_content_type", "Knowledge Page")
          .not("topic_id", "is", null)
          .order("opportunity_score", { ascending: false })
          .limit(limit),
        "read opportunities",
      ) as Opportunity[];
    },
    async claim(o, execution) {
      const rows = must(
        await supabase.from("opportunities")
          .update({ status: STATUS_FOR_STATE.requested, metadata: { ...(o.metadata ?? {}), execution } })
          .eq("id", o.id).eq("status", "new").select("id"),
        "claim opportunity",
      ) as { id: string }[];
      return rows.length === 1;
    },
    async record(o, execution) {
      mustOk(
        await supabase.from("opportunities")
          .update({ status: STATUS_FOR_STATE[execution.state], metadata: { ...(o.metadata ?? {}), execution } })
          .eq("id", o.id),
        "record execution",
      );
    },
    async call(endpoint, payload) {
      const res = await fetch(`${base}/functions/v1/${endpoint}`, {
        method: "POST",
        headers: internalHeaders(),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(GENERATOR_TIMEOUT_MS),
      });
      const text = await res.text();
      let parsed: unknown = null;
      try { parsed = JSON.parse(text); } catch { /* not JSON: classified as an invalid contract reply */ }
      return { status: res.status, body: parsed };
    },
    newId: () => crypto.randomUUID(),
    now: () => new Date().toISOString(),
    pause: () => new Promise((r) => setTimeout(r, 3000)),
  };

  if (dryRun) {
    try {
      return json({ ok: true, generation_enabled: generationEnabled(), ...(await runDispatch(deps, { dryRun: true, limit: MAX_PER_RUN, runId: null })) });
    } catch (e) {
      return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
    }
  }

  // Execution needs the server-side switch as well as the explicit request.
  // Refused before the run lock, so nothing is claimed, written or called.
  if (!generationEnabled()) return json({ ...GENERATION_DISABLED_BODY, dry_run: false, items: [], counts: {} }, 403);

  const runId = await startRun(supabase, "orchestrate-content", 30);
  if (!runId) return lockedResponse("orchestrate-content", corsHeaders);

  try {
    const result = await runDispatch(deps, { dryRun: false, limit: MAX_PER_RUN, runId });
    const c = result.counts;
    await finishRun(supabase, runId, result.run_status, {
      processed: result.items.length,
      published: 0,
      updated: c["completed"] ?? 0,
      duplicates_blocked: c["blocked"] ?? 0,
      failed: (c["failed"] ?? 0) + (c["uncertain"] ?? 0),
      details: { items: result.items, counts: c },
    });
    return json({ ok: result.run_status === "success", run_id: runId, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await finishRun(supabase, runId, "failed", {}, message);
    return json({ ok: false, run_id: runId, error: message }, 500);
  }
});

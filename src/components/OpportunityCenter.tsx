import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Compass, Zap, TrendingUp, AlertTriangle, RefreshCw, Play, X, Search } from "lucide-react";
import {
  OPERATIONAL_SOURCES, RESEARCH_SOURCE, RESEARCH_STATUS,
  sortResearch, toResearchView, type ResearchRow, type ResearchView,
} from "@/lib/opportunitySources";

type Evidence = { basis?: string; note?: string; [key: string]: unknown };

interface Opportunity {
  id: string;
  keyword: string | null;
  category: string | null;
  source: string | null;
  recommended_content_type: string | null;
  opportunity_score: number | null;
  search_demand_score: number | null;
  commercial_score: number | null;
  competition_score: number | null;
  momentum_score: number | null;
  coverage_score: number | null;
  status: string;
  metadata: {
    evidence?: Record<string, Evidence | string | undefined>;
    score?: { evidence_level?: string };
    execution?: { id?: string; state?: string; reason?: string; slug?: string | null };
  } | null;
}

// How each number was obtained. Shown next to every opportunity so a score is
// never read as more than it is.
const BASIS_LABEL: Record<string, string> = {
  measured_first_party: "Målt (egen GSC)",
  external_estimate: "Eksternt estimat",
  internal_signal: "Internt signal",
  editorial_prior: "Redaksjonell antakelse",
  unknown: "Ukjent",
};

const STATUS_LABEL: Record<string, string> = {
  new: "Ny",
  dispatching: "Sendt – resultat ikke bekreftet",
  in_progress: "Akseptert av generator",
  done: "Fullført",
  blocked: "Stoppet av duplikatkontroll",
  failed: "Feilet",
  uncertain: "Usikkert – krever manuell kontroll",
  dismissed: "Avvist",
};

const evidenceOf = (o: Opportunity, key: string): Evidence | null => {
  const v = o.metadata?.evidence?.[key];
  return v && typeof v === "object" ? v : null;
};
const basisOf = (o: Opportunity, key: string) => evidenceOf(o, key)?.basis ?? "unknown";
const impressionsOf = (o: Opportunity) => {
  const v = evidenceOf(o, "first_party_visibility");
  return v?.basis === "measured_first_party" && typeof v["impressions_28d"] === "number" ? v["impressions_28d"] : null;
};

const RESEARCH_PAGE = 25;
const nb = new Intl.NumberFormat("nb-NO");
// Unknown stays "ukjent"; a provider zero that was never validated is marked.
const estimate = (r: ResearchView, field: "volume" | "kd" | "cpc") => {
  const v = r[field];
  if (v === null) return "ukjent";
  const text = field === "cpc" ? `${v.toFixed(2)} ${r.cpcCurrency ?? ""}`.trim() : nb.format(v);
  return r.unvalidatedZeros.includes(field) ? `${text} (ikke validert)` : text;
};

const scoreColor = (n: number) =>
  n >= 70 ? "bg-emerald-100 text-emerald-800"
  : n >= 50 ? "bg-amber-100 text-amber-800"
  : "bg-muted text-muted-foreground";

export const OpportunityCenter = () => {
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [computing, setComputing] = useState(false);
  const [orchestrating, setOrchestrating] = useState(false);
  const [research, setResearch] = useState<ResearchView[]>([]);
  const [researchCategory, setResearchCategory] = useState("");
  const [researchLimit, setResearchLimit] = useState(RESEARCH_PAGE);

  const load = async () => {
    setLoading(true);
    // Operative opportunities and imported keyword research are read apart, so
    // research rows without a score can never crowd out the engine's own list.
    const [operative, imported] = await Promise.all([
      supabase
        .from("opportunities")
        .select("*")
        .in("source", [...OPERATIONAL_SOURCES])
        .order("opportunity_score", { ascending: false, nullsFirst: false })
        .limit(100),
      supabase
        .from("opportunities")
        .select("id, keyword, category, source, status, metadata")
        .eq("source", RESEARCH_SOURCE)
        .eq("status", RESEARCH_STATUS)
        .limit(1000),
    ]);
    setItems((operative.data as Opportunity[] | null) ?? []);
    setResearch(sortResearch(((imported.data as ResearchRow[] | null) ?? []).map(toResearchView)));
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const compute = async () => {
    setComputing(true);
    toast.info("Beregner muligheter...");
    const { data, error } = await supabase.functions.invoke("compute-opportunities");
    setComputing(false);
    if (error || (data as any)?.ok === false) return toast.error(error?.message ?? (data as any)?.error ?? "Beregningen feilet");
    toast.success(`Beregnet ${(data as any)?.opportunities ?? 0} muligheter`);
    load();
  };

  // Dry run by default: shows what would be sent, writes nothing and calls no generator.
  const orchestrate = async (execute: boolean) => {
    if (execute && !window.confirm("Dette starter AI-generering for opptil 3 muligheter. Fortsette?")) return;
    setOrchestrating(true);
    const { data, error } = await supabase.functions.invoke("orchestrate-content", { body: { dry_run: !execute } });
    setOrchestrating(false);
    const result = data as { ok?: boolean; error?: string; items?: { state?: string }[]; counts?: Record<string, number> } | null;
    if (error || !result) {
      // The server refuses execution while generation is switched off there.
      const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
      const detail = (context?.json ? await context.json().catch(() => null) : null) as { generation_disabled?: boolean } | null;
      if (detail?.generation_disabled) return toast.warning("AI-generering er slått av på serveren. Ingenting er endret.");
      return toast.error(error?.message ?? "Orkestreringen feilet");
    }
    if (result.error) return toast.error(result.error);
    const items = result.items ?? [];
    if (!execute) {
      toast.info(`Forhåndsvisning: ${items.filter((i) => i.state === "planned").length} muligheter ville blitt sendt. Ingenting er endret.`);
      return;
    }
    const c = result.counts ?? {};
    const summary = `Fullført ${c["completed"] ?? 0}, stoppet ${c["blocked"] ?? 0}, feilet ${c["failed"] ?? 0}, usikre ${c["uncertain"] ?? 0}`;
    if (result.ok) toast.success(summary); else toast.warning(summary);
    load();
  };

  const dismiss = async (id: string) => {
    await supabase.from("opportunities").update({ status: "dismissed" }).eq("id", id);
    setItems((prev) => prev.filter((p) => p.id !== id));
  };

  const top = items.slice(0, 12);
  const risingTopics = items.filter((i) => i.source === "topics").slice(0, 8);
  const risingEntities = items.filter((i) => i.source === "entities").slice(0, 8);
  const highCommercial = [...items].sort((a, b) => (b.commercial_score ?? 0) - (a.commercial_score ?? 0)).slice(0, 8);
  const measuredVisibility = items
    .filter((i) => impressionsOf(i) !== null)
    .sort((a, b) => (impressionsOf(b) ?? 0) - (impressionsOf(a) ?? 0))
    .slice(0, 8);
  const gaps = [...items].filter((i) => i.coverage_score !== null && i.coverage_score < 30).slice(0, 8);

  const researchCategories = useMemo(
    () => [...new Set(research.map((r) => r.category).filter((c): c is string => !!c))].sort(),
    [research],
  );
  const researchVisible = researchCategory ? research.filter((r) => r.category === researchCategory) : research;

  const renderRow = (o: Opportunity) => (
    <div key={o.id} className="flex items-center justify-between gap-2 py-2 border-b border-border/60 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate">{o.keyword || "—"}</div>
        <div className="flex flex-wrap gap-1.5 mt-1 text-[11px] text-muted-foreground">
          {o.category && <span>{o.category}</span>}
          {o.recommended_content_type && <span>· {o.recommended_content_type}</span>}
          {o.status !== "new" && <span>· {STATUS_LABEL[o.status] ?? o.status}</span>}
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
          <span>Søkeetterspørsel: {BASIS_LABEL[basisOf(o, "search_demand")]}</span>
          <span>
            · Egen synlighet: {impressionsOf(o) !== null
              ? `${impressionsOf(o)} visninger/28 d (${BASIS_LABEL["measured_first_party"]})`
              : BASIS_LABEL["unknown"]}
          </span>
          <span>· Kommersielt: {BASIS_LABEL[basisOf(o, "commercial_intent")]}</span>
        </div>
        {o.metadata?.execution?.reason && o.status !== "new" && (
          <div className="mt-1 text-[11px] text-muted-foreground truncate" title={o.metadata.execution.id}>
            {o.metadata.execution.reason}
          </div>
        )}
      </div>
      <Badge
        className={scoreColor(o.opportunity_score ?? 0)}
        variant="secondary"
        title="Redaksjonell prioritet fra interne signaler. Ikke målt søkeetterspørsel."
      >
        {o.opportunity_score === null ? "–" : Math.round(o.opportunity_score)}
      </Badge>
      <Button size="sm" variant="ghost" onClick={() => dismiss(o.id)} title="Avvis">
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Compass className="h-5 w-5" /> Opportunity Center
          </h2>
          <p className="text-sm text-muted-foreground">
            Redaksjonelle prioriteringer fra interne signaler. Søkeetterspørsel, konkurranse og
            inntekt er ukjent til en dokumentert kilde er koblet til; GSC viser kun egen synlighet.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Oppdater
          </Button>
          <Button size="sm" onClick={compute} disabled={computing}>
            <Zap className="h-4 w-4 mr-1" /> Beregn
          </Button>
          <Button size="sm" variant="outline" onClick={async () => {
            toast.info("Beregner autoritet...");
            const { error } = await supabase.functions.invoke("compute-authority");
            if (error) toast.error(error.message); else toast.success("Autoritet oppdatert");
          }}>
            <Compass className="h-4 w-4 mr-1" /> Autoritet
          </Button>
          <Button size="sm" variant="outline" onClick={async () => {
            toast.info("Bygger interne lenker...");
            const { error } = await supabase.functions.invoke("build-internal-links");
            if (error) toast.error(error.message); else toast.success("Lenkegraf oppdatert");
          }}>
            <Compass className="h-4 w-4 mr-1" /> Lenker
          </Button>
          <Button size="sm" variant="outline" onClick={() => orchestrate(false)} disabled={orchestrating}>
            <Play className="h-4 w-4 mr-1" /> Forhåndsvis orkestrering
          </Button>
          <Button size="sm" variant="default" onClick={() => orchestrate(true)} disabled={orchestrating}>
            <Play className="h-4 w-4 mr-1" /> Kjør (AI-generering)
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4" /> Topp muligheter</CardTitle></CardHeader>
          <CardContent>
            {top.length === 0 ? <p className="text-sm text-muted-foreground">Ingen data – kjør "Beregn" for å starte.</p> : top.map(renderRow)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Dekningsgap</CardTitle></CardHeader>
          <CardContent>{gaps.length === 0 ? <p className="text-sm text-muted-foreground">Ingen gap funnet.</p> : gaps.map(renderRow)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Tema med mest intern aktivitet</CardTitle></CardHeader>
          <CardContent>{risingTopics.map(renderRow)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Entiteter med mest intern aktivitet</CardTitle></CardHeader>
          <CardContent>{risingEntities.map(renderRow)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Redaksjonell kommersiell prioritet (ikke målt)</CardTitle></CardHeader>
          <CardContent>{highCommercial.map(renderRow)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Målt egen synlighet i søk (GSC, 28 dager)</CardTitle></CardHeader>
          <CardContent>
            {measuredVisibility.length === 0
              ? <p className="text-sm text-muted-foreground">Ingen målte visninger for disse sidene ennå.</p>
              : measuredVisibility.map(renderRow)}
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Search className="h-4 w-4" /> Søkeordsresearch (kun observasjon)
              </CardTitle>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Kategori
                <select
                  className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
                  value={researchCategory}
                  onChange={(e) => { setResearchCategory(e.target.value); setResearchLimit(RESEARCH_PAGE); }}
                >
                  <option value="">Alle ({research.length})</option>
                  {researchCategories.map((c) => (
                    <option key={c} value={c}>{c} ({research.filter((r) => r.category === c).length})</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              Importerte leverandørestimater for Norge, sortert etter estimert volum. Ikke målt trafikk,
              ikke del av mulighetslisten over, og utløser aldri innholdsproduksjon.
            </p>
          </CardHeader>
          <CardContent>
            {researchVisible.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ingen importerte søkeord.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] text-muted-foreground">
                    <tr className="border-b border-border/60">
                      <th className="py-2 pr-3 font-medium">Søkeord</th>
                      <th className="py-2 pr-3 font-medium">Kategori</th>
                      <th className="py-2 pr-3 font-medium">Fagområde</th>
                      <th className="py-2 pr-3 font-medium text-right">Volum (Semrush)</th>
                      <th className="py-2 pr-3 font-medium text-right">KD</th>
                      <th className="py-2 pr-3 font-medium text-right">CPC</th>
                      <th className="py-2 pr-3 font-medium text-right">Volum (Abency)</th>
                      <th className="py-2 font-medium">Eksisterende side</th>
                    </tr>
                  </thead>
                  <tbody>
                    {researchVisible.slice(0, researchLimit).map((r) => (
                      <tr key={r.id} className="border-b border-border/60 last:border-0">
                        <td className="py-2 pr-3 font-medium">{r.keyword}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{r.category ?? "–"}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {r.vertical ? `${r.vertical}${r.verticalConfirmed ? "" : " (forslag)"}` : "–"}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{estimate(r, "volume")}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{estimate(r, "kd")}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{estimate(r, "cpc")}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {r.abencyVolume === null ? "–" : nb.format(r.abencyVolume)}
                        </td>
                        <td className="py-2 text-muted-foreground">{r.existingPage ?? "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {researchVisible.length > researchLimit && (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setResearchLimit(researchVisible.length)}>
                Vis alle {researchVisible.length}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

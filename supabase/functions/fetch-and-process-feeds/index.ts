import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireAdmin } from "../_shared/admin-auth.ts";
import { startRun, finishRun } from "../_shared/run-lock.ts";
import { evaluateDuplicate, recordVerdict } from "../_shared/dupe.ts";
import { normalizeUrl } from "../_shared/semantic.ts";
import { ingestionMode } from "./mode.ts";
import { normalizeImageUrl } from "./image-url.ts";
import { evaluatePublishEligibility } from "./publish-eligibility.ts";
import { bindRegisteredCandidate, CANDIDATE_REGISTRY_JOB, parsePipelineRequest, registryRequest, requestedCandidateId } from "./candidate-registry.ts";
import type { DbClient } from "../_shared/db.ts";
import { parseRSS, type RSSItem } from "./rss-parse.ts";
import { attemptCostCeiling, BUILD_ID, candidateScopeBlocker, feedInPilotScope, parsePilotScope, pilotFeedItemLimit, PILOT_LIMITS, PILOT_MODELS, pilotSwitches, scopeChanged, worstCaseCredits } from "./pilot-controls.ts";
import { discover, sourceKey } from "./discovery.ts";
import { evaluateEditorialGate, GATE_VERSION } from "./editorial-gate.ts";
import { sourceForUrl } from "./source-registry.ts";
import { type FeedOutcome, runDiagnostics } from "./run-diagnostics.ts";
import { nextRegisteredCandidate, pilotEligible, readPrimaryEvidence, registryObservations } from "./candidate-evidence.ts";
import { withSourceAttribution } from "./source-attribution.ts";


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface RSSFeed {
  id: string;
  name: string;
  url: string;
  active: boolean;
}

const RATE_LIMIT = {
  maxRetries: 3,
  baseDelayMs: 3000,
  maxDelayMs: 45000,
  aiRequestDelayMs: 2000,
  maxArticlesPerRun: 8,
  maxFeedsPerRun: 7,
};

const PRE_AI_THRESHOLD = 0.55;
// Upper bound on the generation prompt (instructions + up to 6000 characters of evidence).
const PROMPT_CHARS_CEILING = 12000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Source authority tiers
const TIER_1_SOURCES = ['Reuters', 'AP News', 'CNBC', 'CoinDesk', 'TechCrunch', 'Digi.no', 'Teknisk Ukeblad', 'The Block', 'Bloomberg'];
const TIER_2_SOURCES = ['Google News', 'The Verge', 'Wired', 'MarketWatch', 'VentureBeat', 'Ars Technica', 'Shifter'];

// High-value keywords for scoring
const HIGH_VALUE_KEYWORDS = [
  'ai', 'artificial intelligence', 'bitcoin', 'btc', 'ethereum', 'crypto', 'blockchain',
  'billion', 'million', 'ipo', 'merger', 'acquisition', 'startup', 'funding', 'venture',
  'breaking', 'crash', 'surge', 'record', 'hack', 'breach', 'launch', 'nvidia', 'openai',
  'google', 'apple', 'microsoft', 'meta', 'amazon', 'tesla', 'regulation', 'sec', 'fed',
  'interest rate', 'inflation', 'recession', 'bull', 'bear', 'rally', 'etf',
  'norge', 'norsk', 'oslo børs', 'dnb', 'equinor', 'telenor', 'vipps'
];

const MARKETRENDS_CATEGORIES = [
  'finans', 'finance', 'market', 'stock', 'crypto', 'bitcoin', 'blockchain',
  'ai', 'tech', 'startup', 'venture', 'investment', 'trading', 'economy',
  'bank', 'fintech', 'defi', 'nft', 'regulation', 'innovation'
];

function calculatePreAIScore(item: RSSItem, feedName: string, now = Date.now()): number {
  let score = 0;
  const titleLower = (item.title || '').toLowerCase();
  const descLower = (item.description || '').toLowerCase();
  const combined = titleLower + ' ' + descLower;

  // Source authority
  if (TIER_1_SOURCES.some(s => feedName.toLowerCase().includes(s.toLowerCase()))) {
    score += 0.25;
  } else if (TIER_2_SOURCES.some(s => feedName.toLowerCase().includes(s.toLowerCase()))) {
    score += 0.15;
  } else {
    score += 0.08;
  }

  // High-value keywords (count matches, cap at 0.25)
  const keywordMatches = HIGH_VALUE_KEYWORDS.filter(k => combined.includes(k)).length;
  score += Math.min(keywordMatches * 0.05, 0.25);

  // Title quality
  const titleLen = (item.title || '').length;
  if (titleLen >= 30 && titleLen <= 90) score += 0.08;

  // Category relevance
  const categoryMatches = MARKETRENDS_CATEGORIES.filter(c => combined.includes(c)).length;
  score += Math.min(categoryMatches * 0.04, 0.15);

  // Freshness
  if (item.pubDate) {
    try {
      const pubTime = new Date(item.pubDate).getTime();
      const hoursAgo = (now - pubTime) / (1000 * 60 * 60);
      if (hoursAgo < 6) score += 0.10;
      else if (hoursAgo < 24) score += 0.05;
      else if (hoursAgo > 72) score -= 0.10;
    } catch { /* ignore parse errors */ }
  }

  return Math.max(0, Math.min(score, 1.0));
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function getBackoffDelay(retryCount: number): number {
  return Math.min(RATE_LIMIT.baseDelayMs * Math.pow(2, retryCount), RATE_LIMIT.maxDelayMs) + Math.random() * 1500;
}

function calculateBackupScore(article: {
  content: string; meta_description: string | null; tags: string[];
  article_type: string | null; image_url: string | null; title: string;
}): number {
  let score = 0.45;
  const wordCount = article.content.split(/\s+/).length;
  if (wordCount > 800) score += 0.15;
  else if (wordCount > 500) score += 0.10;
  else if (wordCount > 300) score += 0.05;
  if (article.content.includes('## ') || article.content.includes('### ')) score += 0.10;
  if (article.meta_description && article.meta_description.length >= 100) score += 0.10;
  if (article.tags && article.tags.length >= 3) score += 0.10;
  if (article.article_type && ['analysis', 'guide', 'feature', 'breaking'].includes(article.article_type)) score += 0.10;
  if (article.image_url) score += 0.05;
  return Math.min(score, 1.0);
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function sourceEvidenceText(item: RSSItem): string {
  return stripHtml(item.content || item.description || '');
}

function generateSlug(title: string): string {
  return title.toLowerCase()
    .replace(/[æ]/g, 'ae').replace(/[ø]/g, 'o').replace(/[å]/g, 'a')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 100);
}

async function processArticleWithAI(item: RSSItem, sourceName: string): Promise<any> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return null;

  const cleanContent = sourceEvidenceText(item);

  const systemPrompt = `Du er redaksjonen i Marketrends.no – en norsk, uavhengig fagpublikasjon innen finans, fintech, teknologi og investeringer. Skriv som en nøktern, objektiv finansjournalist.

REGLER:
- Aldri direkte oversettelse. Omskriv og kontekstualiser for norske lesere.
- Saklig, presist, forklarende språk. Ingen hype eller salgsretorikk.
- Tittel: <70 tegn, presis og nyhetsverdig (ikke clickbait)
- Meta: 140-160 tegn, faktabasert
- Korte avsnitt (2-4 setninger)
- Mål 500–700 ord når kildegrunnlaget faktisk støtter det
- Aldri finn på fakta, sitater, tall, årsakssammenhenger eller norsk relevans som ikke kan støttes av kilden
- Hvis kildegrunnlaget er tynt: skriv kortere og nøkternt; kvalitetssystemet skal heller stoppe publisering enn at du fyller ut med antakelser
- Alltid norsk kontekst eller referanse, men skill tydelig mellom kildefakta og redaksjonell konsekvensanalyse
- Bruk bare tall som står i kildeteksten, med samme enhet, valuta, periode og retning som kilden. Ikke regn ut, avrund eller kombiner tall selv
- Ingen trendpåstander, prognoser, forventninger eller henvisninger til analytikere, eksperter, økonomer eller markedsaktører som ikke står i kilden
- Oppgi en årsak bare når kilden selv oppgir den, og gjengi den slik kilden gjør. Ikke legg til egne årsaksforklaringer
- Ikke trekk slutninger kilden ikke trekker. Eksempel: lavere sparerate betyr ikke at husholdningene bruker oppsparte midler
- Under «Bakgrunn» står bare det kilden dokumenterer. Egen forklaring av betydningen hører hjemme under «Norsk kontekst» og «Konsekvenser», uten nye tall, og formulert som redaksjonens vurdering
- Ikke skriv kildelenke eller «Kilde:»-linje; den legges til automatisk

STRUKTUR:
1. **Ingress** – 2 setninger som oppsummerer saken objektivt
2. **Bakgrunn** – 3-4 avsnitt med fakta og kontekst
3. **Norsk kontekst** – Hva betyr dette for Norge/norske aktører?
4. **Konsekvenser** – Hva skjer videre, implikasjoner

KATEGORIER: "Krypto & Trading", "Teknologi & AI", "Finans & Marked", "Gründer & Startups", "Penger & Karriere", "Trender & Analyse", "Guider & Forklart"
ARTIKKELTYPE: "news" (nyhetssak fra en primærkilde), "breaking" (akutt nyhet), "analysis" (dybdeanalyse), "guide" (forklarende), "feature" (lengre reportasje)

RETURNER JSON:
{"title":"...","meta_description":"...","category":"...","article_type":"...","tags":["t1","t2","t3","t4","t5"],"content":"## ...\\n\\n**Ingress:** ...\\n\\n### Bakgrunn\\n...\\n\\n### Norsk kontekst\\n...\\n\\n### Konsekvenser\\n...","archived_sources":["url"],"risk_warning":"...","ai_quality_score":0.85}`;

  const userPrompt = `Skriv om til norsk fagartikkel for Marketrends.no. Ikke oversett direkte – kontekstualiser for norske lesere.

TITTEL: ${item.title}
KILDE: ${sourceName}
INNHOLD: ${cleanContent.substring(0, 6000)}

Gi ai_quality_score (0.0-1.0) basert på faglig verdi, norsk relevans og redaksjonell kvalitet.`;

  // One provider call per attempt: the pilot never retries.
  for (let retry = 0; retry < PILOT_LIMITS.maxProviderCallsPerAttempt; retry++) {
    try {
      const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: PILOT_MODELS.generation,
          max_tokens: PILOT_LIMITS.maxOutputTokens,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ],
        }),
      });

      if (response.status === 429) {
        console.log("Rate limited (429); not retried");
        return null;
      }

      if (response.status === 402) {
        console.log("⚠️ AI credits depleted (402) – skipping remaining articles");
        return { _status: "credits_depleted" };
      }

      if (!response.ok) {
        console.error(`AI error: ${response.status}`);
        return null;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) return null;

      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return null;

      try {
        const parsed = JSON.parse(jsonMatch[0]);
        let qualityScore = null;
        if (typeof parsed.ai_quality_score === 'number') qualityScore = parsed.ai_quality_score;
        else if (typeof parsed.ai_quality_score === 'string') {
          const n = parseFloat(parsed.ai_quality_score);
          if (!isNaN(n)) qualityScore = n;
        }
        if (qualityScore === null) {
          const m = content.match(/"ai_quality_score"\s*:\s*([\d.]+)/);
          if (m) qualityScore = parseFloat(m[1]);
        }
        if (qualityScore !== null) qualityScore = Math.max(0, Math.min(1, qualityScore));
        parsed.ai_quality_score = qualityScore;
        parsed._usage = data.usage ?? null;
        return parsed;
      } catch { return null; }
    } catch (error) {
      console.error("AI processing error:", error);
    }
  }
  return null;
}

async function logToSystem(supabase: any, logLevel: string, logType: string, message: string, context?: any, articleId?: string, feedId?: string) {
  try {
    await supabase.from('system_logs').insert({
      log_level: logLevel, log_type: logType, message,
      context: context || null, article_id: articleId || null, feed_id: feedId || null,
    });
  } catch (error) { console.error("Log error:", error); }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const startTime = Date.now();

  // Auth gate: service-role, scheduler (CRON_SECRET) or an admin user JWT.
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const supabase = auth.supabase;
  const pipelineDb = supabase as unknown as DbClient;
  const body = parsePipelineRequest(await req.text().catch(() => null));
  if (!body) {
    return new Response(JSON.stringify({ error: 'invalid_pipeline_request' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  // Version probe: reports which copy is deployed and does nothing else.
  if (body.version_probe === true) {
    return new Response(JSON.stringify({ ok: true, version_probe: true, build: BUILD_ID, gate: GATE_VERSION, ai_calls: 0 }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const { dryRun, fetchOnly, autoPublish: autoPublishRequested } = ingestionMode(body);
  // Three separate server-side switches, all off by default. The request can ask
  // for less than the server allows, never for more.
  const switches = pilotSwitches();
  const { registryOnly, error: modeError } = registryRequest(body, auth.actor, switches.discovery);
  if (modeError) {
    return new Response(JSON.stringify({ error: modeError }), {
      status: modeError === 'registry_requires_admin' ? 403 : 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const generationRequested = !dryRun && !fetchOnly && !registryOnly;
  if (generationRequested && !switches.generation) {
    return new Response(JSON.stringify({
      ok: false, generation_disabled: true, ai_calls: 0,
      error: 'AI generation is switched off on the server. dry_run and fetch_only are still available.',
    }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  const pilotId = typeof body.pilot_id === 'string' && UUID.test(body.pilot_id) ? body.pilot_id : null;
  if (generationRequested && !pilotId) {
    return new Response(JSON.stringify({ ok: false, error: 'pilot_id_required', ai_calls: 0 }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  // Generation is bound to one candidate already stored in the registry; without it nothing starts.
  // A scheduled pilot run ("pilot_run": true) names none: it registers this run's candidates first
  // and takes the strongest registered one. It needs the discovery switch as well.
  const pilotRun = generationRequested && body.pilot_run === true;
  let candidateId = requestedCandidateId(body);
  if (pilotRun && (!switches.discovery || 'candidate_id' in body)) {
    return new Response(JSON.stringify({ ok: false, error: switches.discovery ? 'invalid_pipeline_request' : 'discovery_disabled', ai_calls: 0 }), {
      status: switches.discovery ? 400 : 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (generationRequested && !candidateId && !pilotRun) {
    return new Response(JSON.stringify({ ok: false, error: 'candidate_id_required', ai_calls: 0 }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const autoPublish = autoPublishRequested && switches.autoPublish;
  // The pilot's own persistent record: source allowlist, publication cap and content profile.
  // Unreadable, expired, killed or not yet authorised: nothing is fetched and nothing is generated.
  let pilotScope: ReturnType<typeof parsePilotScope> = null;
  if (generationRequested) {
    const { data: scopeRow, error: scopeError } = await supabase.rpc('editorial_pilot_scope', { _pilot_id: pilotId });
    pilotScope = scopeError ? null : parsePilotScope(scopeRow);
    if (!pilotScope || !pilotScope.active) {
      return new Response(JSON.stringify({ ok: false, error: pilotScope ? 'pilot_not_active' : 'pilot_scope_unavailable', ai_calls: 0 }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // Read again immediately before every reservation: a pilot that was stopped, expired or given
  // other feeds while this run was reading must end the run, never widen it.
  const scopeStillAuthorised = async (): Promise<boolean> => {
    if (!pilotScope) return false;
    const { data, error } = await supabase.rpc('editorial_pilot_scope', { _pilot_id: pilotId });
    const current = error ? null : parsePilotScope(data);
    return !!current && current.active && !scopeChanged(pilotScope, current);
  };

  const runId = dryRun ? null : await startRun(
    pipelineDb, registryOnly ? CANDIDATE_REGISTRY_JOB : 'fetch-and-process-feeds', 20,
  );
  if (!dryRun && !runId) {
    return new Response(JSON.stringify({ ok: false, skipped: true, reason: 'run already in progress' }), {
      status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let totalSemanticDupes = 0;
  let totalFailed = 0;

  try {
    console.log("Starting Marketrends.no feed processing...");

    if (!dryRun) await logToSystem(supabase, 'info', 'rss_fetch', 'Starting feed processing', { run_id: runId });


    // Fetch active feeds, rotate by least recently fetched
    const feedQuery = supabase
      .from('rss_feeds').select('*').eq('active', true)
      .order('last_fetched', { ascending: true, nullsFirst: true });
    const { data: allFeeds, error: feedsError } = await (registryOnly ? feedQuery.order('id') : feedQuery);

    if (feedsError) throw feedsError;

    // A pilot run reads only feeds of sources approved for automatic publishing; rotation is untouched.
    const pilotFeed = (feed: { id: string; url: string }) => { const s = sourceForUrl(feed.url); return !!s && s.kind === 'primary' && s.autoPublish && !!pilotScope && feedInPilotScope(feed.id, s.host, pilotScope); };
    const feeds = (allFeeds || []).filter(feed => !generationRequested || pilotFeed(feed)).slice(0, RATE_LIMIT.maxFeedsPerRun);
    console.log(`Processing ${feeds.length} of ${allFeeds?.length || 0} active feeds`);

    let totalProcessed = 0;
    let totalNew = 0;
    let totalAutoPublished = 0;

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: publishedLast24hCount } = registryOnly ? { count: 0 } : await supabase
      .from('articles')
      .select('id', { count: 'exact', head: true })
      .eq('published', true)
      .gte('created_at', since24h);
    const publishedLast24h = publishedLast24hCount || 0;
    let totalSkippedLowScore = 0;
    let creditsDepleted = false;
    let consecutiveFailures = 0;
    const results: any[] = [];

    // Collect all items from all feeds first, then score and sort
    const allItems: { item: RSSItem; feedName: string; feedId: string; preScore: number }[] = [];
    const feedChecks: { name: string; status: number | null; items: number; error?: string; feed_id?: string }[] = [];
    // Journal only: one outcome per feed read, so a silent or failing feed is visible afterwards.
    const feedOutcomes: FeedOutcome[] = [];
    const diagnose = (candidates: Parameters<typeof runDiagnostics>[0]['candidates'], evidence?: Parameters<typeof runDiagnostics>[0]['evidence']) =>
      runDiagnostics({
        now: startTime, build: BUILD_ID, gate: GATE_VERSION, feeds: feedOutcomes, candidates, evidence,
        items: allItems.map(entry => ({ feedId: entry.feedId, link: entry.item.link, pubDate: entry.item.pubDate })),
      });

    for (const feed of (feeds as RSSFeed[])) {
      try {
        const rssResponse = await fetch(feed.url, {
          headers: { 'User-Agent': 'Marketrends.no/1.0 (feed-processor)' },
          signal: AbortSignal.timeout(10000),
        });
        feedOutcomes.push({ feed_id: feed.id, name: feed.name, status: rssResponse.status });

        if (dryRun || fetchOnly || registryOnly) {
          const items = rssResponse.ok ? parseRSS(await rssResponse.text(), 5, registryOnly) : [];
          feedChecks.push({
            name: feed.name, status: rssResponse.status, items: items.length,
            ...(registryOnly ? { feed_id: feed.id } : {}),
          });
          for (const item of items) {
            allItems.push({
              item, feedName: feed.name, feedId: feed.id,
              preScore: calculatePreAIScore(item, feed.name, registryOnly ? startTime : undefined),
            });
          }
          if (!dryRun && !registryOnly) await supabase.from('rss_feeds').update({ last_fetched: new Date().toISOString() }).eq('id', feed.id);
          continue;
        }

        if (pilotRun && !rssResponse.ok) { feedChecks.push({ name: feed.name, status: rssResponse.status, items: 0 }); continue; }
        if ([401, 403, 404].includes(rssResponse.status)) {
          console.warn(`⚠️ Deactivating feed ${feed.name} (HTTP ${rssResponse.status})`);
          await supabase.from('rss_feeds').update({ active: false }).eq('id', feed.id);
          await logToSystem(supabase, 'warn', 'rss_fetch', `Auto-deactivated: ${feed.name} (${rssResponse.status})`, { status: rssResponse.status }, undefined, feed.id);
          continue;
        }

        if (!rssResponse.ok) {
          console.error(`Failed: ${feed.name} (${rssResponse.status})`);
          await logToSystem(supabase, 'error', 'rss_fetch', `Failed: ${feed.name}`, { status: rssResponse.status }, undefined, feed.id);
          continue;
        }

        const xmlText = await rssResponse.text();
        const items = parseRSS(xmlText, pilotRun ? pilotFeedItemLimit(sourceForUrl(feed.url)?.host) : 5);
        console.log(`Parsed ${items.length} items from ${feed.name}`);

        for (const item of items) {
          const preScore = calculatePreAIScore(item, feed.name);
          allItems.push({ item, feedName: feed.name, feedId: feed.id, preScore });
        }

        // Update last_fetched
        if (!pilotRun) await supabase.from('rss_feeds').update({ last_fetched: new Date().toISOString() }).eq('id', feed.id);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`Error processing ${feed.name}: ${msg}`);
        const known = feedOutcomes.find(outcome => outcome.feed_id === feed.id);
        if (known) known.error = msg; else feedOutcomes.push({ feed_id: feed.id, name: feed.name, status: null, error: msg });
        feedChecks.push({
          name: feed.name, status: null, items: 0, error: msg,
          ...(registryOnly ? { feed_id: feed.id } : {}),
        });
        if (!dryRun && !registryOnly) {
          await logToSystem(supabase, 'error', 'rss_fetch', `Error: ${feed.name}: ${msg}`, null, undefined, feed.id);
          await supabase.from('rss_feeds').update({ last_fetched: new Date().toISOString() }).eq('id', feed.id);
        }
      }
    }

    // Existing graph names (cluster seeds) document on-topic coverage; one bounded read, no AI.
    const runDiscovery = async () => {
      const { data: seedNodes, error: seedError } = await supabase.from('cluster_seed_nodes').select('node_name').limit(500);
      if (seedError) throw new Error(`cluster seed lookup failed: ${seedError.message}`);
      return discover(allItems.map(entry => entry.item), {
        now: startTime, graphTerms: (seedNodes ?? []).map((n: { node_name: string }) => n.node_name),
      });
    };

    if (registryOnly) {
      // Discovery alone qualifies and ranks; evidence is measured on the primary source page.
      const registryCandidates = await runDiscovery();
      const batch = await registryObservations(allItems, registryCandidates,
        link => readPrimaryEvidence(link, PILOT_LIMITS.maxEvidenceChars));
      const { data, error } = await supabase.rpc('record_editorial_candidate_batch', {
        _run_id: runId,
        _items: batch.observations,
      });
      if (error || !data || typeof data !== 'object' || data.run_id !== runId) {
        throw new Error('candidate_registry_write_unconfirmed');
      }
      const report = { ...data, feeds: feedChecks, candidate_evidence: batch.evidence, diagnostics: diagnose(registryCandidates, batch.evidence),
        not_selected_by_discovery: batch.not_selected_by_discovery, selected_beyond_page_limit: batch.selected_beyond_page_limit };
      const failedFeeds = feedChecks.filter(feed => feed.status !== 200).length;
      await finishRun(pipelineDb, runId, failedFeeds > 0 ? 'partial' : 'success', {
        processed: allItems.length, failed: failedFeeds, details: report,
      });
      return new Response(JSON.stringify(report), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (dryRun || fetchOnly) {
      // Rejection reasons are deterministic and cost no AI call; a failed lookup leaves them unknown
      // and never fails the collection run.
      const observed = await runDiscovery().catch(() => null);
      const report = {
        dry_run: dryRun, fetch_only: fetchOnly, feeds: feedChecks,
        total_items_collected: allItems.length,
        items_above_threshold: allItems.filter(i => i.preScore >= PRE_AI_THRESHOLD).length,
        ai_calls: 0, articles_created: 0, articles_auto_published: 0,
        diagnostics: diagnose(observed),
      };
      if (runId) await finishRun(pipelineDb, runId, feedChecks.some(f => f.status !== 200) ? 'partial' : 'success', {
        processed: allItems.length, details: report,
      });
      return new Response(JSON.stringify(report), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const lovableKey = Deno.env.get('LOVABLE_API_KEY') ?? '';
    // Sort by pre-AI score (highest first)
    allItems.sort((a, b) => b.preScore - a.preScore);
    // Deterministic selection before any AI call: only qualified items from sources
    // approved for automatic publishing are considered, strongest first.
    // Existing graph names (cluster seeds) document on-topic coverage; one bounded read, no AI.
    const discovered = await runDiscovery();
    // Only news from sources approved for automatic publishing enters generation; other routes wait for an editor.
    const rank = new Map(discovered.filter(pilotEligible).map((c, index) => [c.sourceKey, index]));
    const keyOf = (link: string) => sourceKey(link) ?? '';
    const discoveryScore = new Map(discovered.map(c => [c.sourceKey, c.score]));
    const ranked = allItems.filter(entry => rank.has(keyOf(entry.item.link)))
      .sort((a, b) => (rank.get(keyOf(a.item.link)) ?? 0) - (rank.get(keyOf(b.item.link)) ?? 0));
    const estimatedCredits = attemptCostCeiling(PROMPT_CHARS_CEILING, startTime);
    let attempts = 0;
    let pilotStop: string | null = null;
    // Secure link: only the registered candidate named in the request may be generated, and it is
    // claimed in the database before the source page is read. No match, no claim, no AI call.
    const rankedKeys: (string | null)[] = [];
    for (const entry of ranked) {
      const { data: key, error: keyError } = await supabase.rpc('editorial_source_key', { _url: entry.item.link });
      rankedKeys.push(!keyError && typeof key === 'string' ? key : null);
    }
    // Scheduled pilot run: store this run's candidates in the registry (own journal run, evidence
    // measured on the source page), then take the strongest one that is registered as qualified.
    let pilotPages: Awaited<ReturnType<typeof registryObservations>>['pages'] | null = null;
    let registryReport: unknown = null;
    let pilotEvidence: Parameters<typeof runDiagnostics>[0]['evidence'] = null;
    if (pilotRun) {
      const registryRunId = await startRun(pipelineDb, CANDIDATE_REGISTRY_JOB, 20);
      if (!registryRunId) pilotStop = 'registry_run_unavailable';
      else {
        const batch = await registryObservations(allItems, discovered, link => readPrimaryEvidence(link, PILOT_LIMITS.maxEvidenceChars));
        const { data: recorded, error: recordError } = await supabase.rpc('record_editorial_candidate_batch', { _run_id: registryRunId, _items: batch.observations });
        const stored = !recordError && recorded && typeof recorded === 'object' && recorded.run_id === registryRunId;
        pilotEvidence = batch.evidence;
        await finishRun(pipelineDb, registryRunId, stored ? 'success' : 'failed', { processed: batch.observations.length, details: stored ? recorded : {} });
        if (!stored) pilotStop = 'candidate_registry_write_unconfirmed';
        else {
          pilotPages = batch.pages;
          registryReport = recorded;
          const keys = rankedKeys.filter((k): k is string => !!k);
          const { data: rows, error: rowsError } = keys.length === 0 ? { data: [], error: null } : await supabase
            .from('editorial_candidates').select('id, source_key, reason_code, claimed_at').in('source_key', keys);
          const next = rowsError ? null : nextRegisteredCandidate(ranked,
            rankedKeys.map(key => (rows ?? []).find((row: { source_key: string }) => row.source_key === key) ?? null));
          if (next) candidateId = next.candidateId;
          else pilotStop = rowsError ? 'candidate_registry_read_failed' : 'no_registered_candidate';
        }
      }
    }
    const { data: registered } = pilotStop ? { data: null } : await supabase.from('editorial_candidates')
      .select('id, source_key, reason_code, claimed_at').eq('id', candidateId).maybeSingle();
    const bound = pilotStop ? null : bindRegisteredCandidate(ranked, rankedKeys, registered, candidateId ?? '');
    let queue: typeof ranked = [];
    // A scheduled run reserves before it claims: a run stopped by a limit or the budget must not
    // use up the candidate. The evidence was read from the source page earlier in this same run.
    let preReserved: string | null = null;
    if (bound && pilotRun) {
      const page = pilotPages?.get(keyOf(bound.item.link));
      const scopeBlocker = candidateScopeBlocker(bound.feedId, keyOf(bound.item.link), pilotScope);
      if (scopeBlocker) pilotStop = scopeBlocker;
      else if (!page || page.reason !== null) pilotStop = `no_source_evidence:${page?.reason ?? 'not_read'}`;
      else if (!(await scopeStillAuthorised())) pilotStop = 'pilot_scope_changed';
      else {
        const { data: reservedId, error: reserveError } = await supabase.rpc('reserve_editorial_pilot_attempt', {
          _pilot_id: pilotId, _run_id: runId, _source_url: bound.item.link, _estimated_credits: estimatedCredits, _feed_id: bound.feedId,
        });
        if (reserveError || typeof reservedId !== 'string') pilotStop = reserveError?.message ?? 'attempt_not_reserved';
        else preReserved = reservedId;
      }
    }
    if (pilotStop) {
      // nothing is claimed and nothing is generated
    } else if (!bound) {
      pilotStop = 'registered_candidate_not_selected';
    } else {
      const { data: claimed, error: claimError } = await supabase.rpc('claim_editorial_candidates', { _ids: [candidateId] });
      if (claimError || !Array.isArray(claimed) || claimed.length !== 1 || claimed[0]?.id !== candidateId ||
          claimed[0]?.source_key !== registered?.source_key) {
        pilotStop = `candidate_not_claimed:${claimError?.message ?? 'unconfirmed'}`;
        if (preReserved) {
          await supabase.rpc('complete_editorial_pilot_attempt', {
            _attempt_id: preReserved, _status: 'failed', _prompt_tokens: null, _completion_tokens: null,
            _actual_credits: null, _article_id: null, _gate_decision: null, _gate_reasons: ['candidate_not_claimed'],
          });
        }
      } else {
        queue = [bound];
      }
    }
    console.log(`Total items collected: ${allItems.length}, processing top ${RATE_LIMIT.maxArticlesPerRun} by score`);

    // Process items in score order
    for (const { item, feedName, feedId } of queue) {
      const preScore = discoveryScore.get(keyOf(item.link)) ?? 0; // discovery is the score of record
      if (attempts >= PILOT_LIMITS.maxAttemptsPerRun || creditsDepleted || pilotStop) break;
      // Exact feed and path, checked again here for every route into generation.
      const queueBlocker = candidateScopeBlocker(feedId, keyOf(item.link), pilotScope);
      if (queueBlocker) { pilotStop = queueBlocker; break; }
      totalProcessed++;

      // Layer 1 — exact/normalized source URL match
      const { data: existing } = await supabase
        .from('articles').select('id').eq('source_url', item.link).maybeSingle();
      if (existing) continue;
      const normalized = normalizeUrl(item.link);
      const { data: urlTwin } = await supabase
        .from('articles').select('id,source_url')
        .ilike('source_url', `%${normalized.split('/').pop() || normalized}%`).limit(5);
      if ((urlTwin || []).some((a: any) => normalizeUrl(a.source_url) === normalized)) {
        totalSemanticDupes++;
        continue;
      }


      // Evidence comes from the official source page itself, read in this run.
      const page = pilotPages?.get(keyOf(item.link)) ?? await readPrimaryEvidence(item.link, PILOT_LIMITS.maxEvidenceChars);
      const sourceReachable = page.reason === null;
      const evidence = page.reason === null ? page.text : '';
      if (!sourceReachable) { pilotStop = `no_source_evidence:${page.reason}`; break; } // no evidence, no AI call

      // Persistent reservation before the provider call: budget, limits, kill switch,
      // expiry, concurrency and replay protection are enforced in the database.
      if (!preReserved && !(await scopeStillAuthorised())) { pilotStop = 'pilot_scope_changed'; break; }
      const { data: attemptId, error: reserveError } = preReserved ? { data: preReserved, error: null } : await supabase.rpc('reserve_editorial_pilot_attempt', {
        _pilot_id: pilotId, _run_id: runId, _source_url: item.link, _estimated_credits: estimatedCredits, _feed_id: feedId,
      });
      if (reserveError || typeof attemptId !== 'string') {
        pilotStop = reserveError?.message ?? 'attempt_not_reserved';
        if (pilotStop === 'candidate_already_processed') { pilotStop = null; continue; }
        break;
      }
      attempts++;
      let usage: { prompt_tokens?: number; completion_tokens?: number } | null = null;
      const closeAttempt = async (status: 'failed' | 'draft' | 'review_required', articleId: string | null,
        decision: string | null, reasons: string[]) => {
        const promptTokens = Number.isSafeInteger(usage?.prompt_tokens) ? usage!.prompt_tokens! : null;
        const completionTokens = Number.isSafeInteger(usage?.completion_tokens) ? usage!.completion_tokens! : null;
        // Measured generation cost plus the worst case for the calls that follow it.
        const measured = promptTokens !== null && completionTokens !== null && estimatedCredits !== null
          ? worstCaseCredits([{ model: PILOT_MODELS.generation, inputTokens: Math.max(promptTokens, 1), outputTokens: completionTokens }])
          : null;
        const generationCeiling = worstCaseCredits([{ model: PILOT_MODELS.generation, inputTokens: PROMPT_CHARS_CEILING, outputTokens: PILOT_LIMITS.maxOutputTokens }]);
        const actual = measured !== null && generationCeiling !== null && estimatedCredits !== null
          ? Number((estimatedCredits - generationCeiling + measured).toFixed(6)) : null;
        const { error } = await supabase.rpc('complete_editorial_pilot_attempt', {
          _attempt_id: attemptId, _status: status, _prompt_tokens: promptTokens, _completion_tokens: completionTokens,
          _actual_credits: actual, _article_id: articleId, _gate_decision: decision, _gate_reasons: reasons,
        });
        if (error) { pilotStop = `ledger_write_failed:${error.message}`; }
      };

      console.log(`[score=${preScore.toFixed(2)}] AI processing: ${item.title.substring(0, 60)}...`);
      const aiResult = await processArticleWithAI({ ...item, content: evidence }, feedName);
      usage = aiResult?._usage ?? null;

      // Credits depleted – stop processing, DON'T create stub articles
      if (aiResult && aiResult._status === "credits_depleted") {
        creditsDepleted = true;
        await closeAttempt('failed', null, null, ['credits_depleted']);
        await logToSystem(supabase, 'warn', 'ai_processing', 'AI credits depleted – stopping batch');
        break;
      }

      if (!aiResult) {
        await closeAttempt('failed', null, null, ['generation_failed']);
        continue;
      }

      consecutiveFailures = 0;
      // The source credit and the cited source are set here from the verified URL, not by the model.
      const creditedSource = sourceForUrl(item.link);
      const creditedName = creditedSource?.name ?? feedName;
      aiResult.content = withSourceAttribution(String(aiResult.content || ''), creditedName, item.link, creditedSource?.licence?.creditLicence);
      aiResult.archived_sources = [item.link];
      const finalSlug = generateSlug(aiResult.title);
      const imageUrl = normalizeImageUrl(item.imageUrl);

      let qualityScore: number;
      let scoreSource: string;
      if (typeof aiResult.ai_quality_score === 'number' && aiResult.ai_quality_score >= 0 && aiResult.ai_quality_score <= 1) {
        qualityScore = aiResult.ai_quality_score;
        scoreSource = 'ai';
      } else {
        qualityScore = calculateBackupScore({
          content: aiResult.content || '', meta_description: aiResult.meta_description || null,
          tags: aiResult.tags || [], article_type: aiResult.article_type || null,
          image_url: imageUrl, title: aiResult.title || ''
        });
        scoreSource = 'backup';
      }

      // Layer 2 — semantic duplicate gate. Blocks re-reporting of the same event
      // across feeds, and yields the embedding we persist with the row.
      let embedding: number[] | null = null;
      let semanticAvailable = true;
      let semanticDecision = 'unique';
      try {
        const verdict = await evaluateDuplicate(pipelineDb, lovableKey, {
          type: 'article',
          ref: finalSlug,
          title: aiResult.title,
          text: aiResult.content || '',
          entities: aiResult.tags || [],
          topics: [aiResult.category].filter(Boolean),
          event: aiResult.title,
          source_url: item.link,
          published_at: new Date().toISOString(),
        });
        embedding = verdict.embedding;
        semanticDecision = verdict.decision;
        if (verdict.decision === 'duplicate') {
          totalSemanticDupes++;
          await recordVerdict(pipelineDb, {
            type: 'article', ref: finalSlug, title: aiResult.title, text: '',
          }, verdict, 'blocked-at-ingest');
          await logToSystem(supabase, 'info', 'ai_processing',
            `🚫 Semantic duplicate blocked: ${aiResult.title.substring(0, 60)}`,
            { score: verdict.score, match: verdict.match });
          await closeAttempt('failed', null, 'REJECT', ['duplicate_article']);
          continue;
        }
        if (verdict.decision === 'merge') {
          await recordVerdict(pipelineDb, {
            type: 'article', ref: finalSlug, title: aiResult.title, text: '',
          }, verdict, 'flagged-near-duplicate');
        }
      } catch (e) {
        // Ingestion may continue as a draft, but publishing fails closed when dedup is unavailable.
        semanticAvailable = false;
        semanticDecision = 'unavailable';
        console.error('semantic dedup failed:', e);
        await logToSystem(supabase, 'warn', 'ai_processing', 'Semantic dedup unavailable; forcing draft/review', {
          error: String(e).slice(0, 300),
        });
      }

      const eligibility = evaluatePublishEligibility({
        qualityScore,
        scoreSource,
        // The deterministic discovery score is the pre-AI score of record.
        preScore: discoveryScore.get(keyOf(item.link)) ?? 0,
        title: aiResult.title || '',
        metaDescription: aiResult.meta_description || null,
        content: aiResult.content || '',
        tagsLength: Array.isArray(aiResult.tags) ? aiResult.tags.length : 0,
        sourceName: feedName,
        sourceApprovedForAutoPublish: sourceForUrl(item.link)?.autoPublish === true,
        sourceEvidenceChars: evidence.length,
        semanticAvailable,
        semanticDecision,
        autoPublishEnabled: autoPublish,
        publishedLast24h,
        autoPublishedThisRun: totalAutoPublished,
        contentProfile: pilotScope?.contentProfile ?? 'standard',
      });

      // V1 editorial gate: can only make the outcome stricter than the limits above.
      const tags: string[] = Array.isArray(aiResult.tags) ? aiResult.tags.filter((t: unknown) => typeof t === 'string').slice(0, 8) : [];
      let graphMatches = 0;
      for (const tag of tags) {
        const [topic, entity] = await Promise.all([
          supabase.rpc('find_topic_by_normalized_name', { _name: tag }),
          supabase.rpc('find_entity_by_normalized_name', { _name: tag }),
        ]);
        if ((topic.data ?? []).length > 0 || (entity.data ?? []).length > 0) graphMatches++;
      }
      const likeTitle = String(aiResult.title || '').replace(/[\\%_]/g, '\\$&');
      const evergreen = await Promise.all(['knowledge_pages', 'guides', 'comparison_pages'].map(table =>
        supabase.from(table).select('id', { count: 'exact', head: true }).ilike('title', likeTitle)));
      const { data: slugRow } = await supabase.from('articles').select('id').eq('slug', finalSlug).maybeSingle();
      const gate = evaluateEditorialGate({
        source: sourceForUrl(item.link), sourceUrl: item.link, sourceReachable,
        sourcePublishedAt: Number.isFinite(Date.parse(item.pubDate)) ? new Date(Date.parse(item.pubDate)).toISOString() : '',
        evidence, title: aiResult.title || '', slug: finalSlug, slugTaken: !!slugRow,
        metaDescription: aiResult.meta_description || '', content: aiResult.content || '',
        archivedSources: Array.isArray(aiResult.archived_sources) ? aiResult.archived_sources : [],
        articleType: aiResult.article_type || '', knownTopicOrEntityMatches: graphMatches,
        semanticAvailable, semanticDecision,
        // A failed lookup counts as a conflict (fail closed).
        evergreenTitleConflict: evergreen.some(r => r.error || (r.count ?? 0) > 0),
        legacyEligible: eligibility.eligible, attemptReserved: true, autoPublishSwitch: autoPublish, now: Date.now(),
      });
      if (gate.decision === 'REJECT') {
        await closeAttempt('failed', null, 'REJECT', gate.reject);
        continue;
      }
      let shouldPublish = false;

      const { data: insertedArticle, error: insertError } = await supabase
        .from('articles')
        .insert({
          title: aiResult.title, slug: finalSlug,
          meta_description: aiResult.meta_description,
          tags: aiResult.tags || [], category: aiResult.category || 'Teknologi & AI',
          article_type: aiResult.article_type || 'news',
          ai_quality_score: qualityScore, content: aiResult.content,
          source_url: item.link, source_name: creditedName,
          // Images are never taken from the source: its reuse terms do not cover them.
          image_url: null, published: false, ai_status: 'success',
          archived_sources: [item.link],
          risk_warning: aiResult.risk_warning || null,
          embedding: embedding as any,
          embedded_at: embedding ? new Date().toISOString() : null,
          processing_log: {
            processed_at: new Date().toISOString(), source: feedName,
            auto_published: shouldPublish, quality_score: qualityScore,
            score_source: scoreSource, pre_ai_score: preScore, run_id: runId,
            auto_publish_enabled: autoPublish,
            publish_eligibility_reasons: eligibility.reasons,
            editorial_gate: gate, pilot_attempt_id: attemptId,
            semantic_available: semanticAvailable,
            semantic_decision: semanticDecision,
          }
        })
        .select().single();

      if (!insertError && insertedArticle) {
        await closeAttempt(gate.decision === 'PUBLISH' ? 'draft' : 'review_required', insertedArticle.id,
          gate.decision, [...gate.reject, ...gate.review]);
        if (gate.decision === 'PUBLISH' && !pilotStop) {
          // The database publishes the draft itself, inside the 24-hour limit.
          const { data: didPublish, error: publishError } = await supabase.rpc('publish_editorial_pilot_article', { _attempt_id: attemptId });
          shouldPublish = !publishError && didPublish === true;
          if (publishError) await logToSystem(supabase, 'warn', 'ai_processing', `Not published: ${publishError.message}`, null, insertedArticle.id);
        }
        totalNew++;
        if (shouldPublish) totalAutoPublished++;
        const logMsg = shouldPublish
          ? `✅ Published: ${aiResult.title.substring(0, 60)} (q=${qualityScore.toFixed(2)}, pre=${preScore.toFixed(2)})`
          : `📋 Queued: ${aiResult.title.substring(0, 60)} (q=${qualityScore.toFixed(2)})`;
        console.log(logMsg);
        await logToSystem(supabase, 'info', 'ai_processing', logMsg, {
          slug: finalSlug, quality_score: qualityScore, score_source: scoreSource,
          pre_ai_score: preScore, auto_published: shouldPublish,
          publish_eligibility_reasons: eligibility.reasons
        }, insertedArticle.id);
        results.push({ title: aiResult.title, slug: finalSlug, quality_score: qualityScore, pre_ai_score: preScore, auto_published: shouldPublish });

        // No AI enrichment call here: the hourly deterministic pass (deterministic_enrich_batch and
        // rebuild_article_clusters) links the article to existing topics, entities and clusters, so
        // an attempt makes exactly two provider calls, both covered by the budget ledger.
      } else if (insertError) {
        await closeAttempt('failed', null, gate.decision, ['article_insert_failed']);
        totalFailed++;
        console.error(`Insert error: ${insertError.message}`);
        await logToSystem(supabase, 'error', 'ai_processing', `Insert failed: ${insertError.message}`, { slug: finalSlug });
      }
    }

    const duration = Date.now() - startTime;
    const summary = {
      timestamp: new Date().toISOString(), duration_ms: duration, run_id: runId,
      feeds_in_batch: feeds.length, total_active_feeds: allFeeds?.length || 0,
      total_items_collected: allItems.length,
      items_above_threshold: allItems.filter(i => i.preScore >= PRE_AI_THRESHOLD).length,
      items_skipped_low_score: totalSkippedLowScore,
      articles_checked: totalProcessed,
      articles_created: totalNew, articles_auto_published: totalAutoPublished,
      duplicates_blocked: totalSemanticDupes,
      insert_failures: totalFailed,
      credits_depleted: creditsDepleted,
      candidate_id: candidateId, generation_attempts: attempts, pilot_stop: pilotStop,
      pilot_run: pilotRun, candidate_registry: registryReport,
      auto_publish_enabled: autoPublish,
      published_last_24h_at_start: publishedLast24h,
      diagnostics: diagnose(discovered, pilotEvidence),
      results,
    };

    console.log("Processing complete:", JSON.stringify(summary));
    await logToSystem(supabase, 'info', 'rss_fetch', 'Processing completed', summary);
    if (runId) await finishRun(pipelineDb, runId, totalFailed > 0 ? 'partial' : 'success', {
      processed: totalProcessed, published: totalAutoPublished, updated: totalNew,
      duplicates_blocked: totalSemanticDupes, failed: totalFailed, details: summary,
    });

    return new Response(JSON.stringify(summary), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error("Feed processing error:", error);
    if (runId) await finishRun(pipelineDb, runId, 'failed', { failed: totalFailed, duplicates_blocked: totalSemanticDupes }, msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

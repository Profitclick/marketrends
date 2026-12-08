-- SEO-09C GATE A – forward content update for three comparison_pages rows (SEO-09C.2)
--
-- OPERATIONAL ARTIFACT. NOT A MIGRATION. Never place this file in a migrations folder.
-- Generated from docs/ops/seo-09c/editorial/*.json (approved proposals) and
-- docs/ops/seo-09c/editorial/production-baseline.json (production values read 8 Dec 2026).
-- Run only after separate, explicit production approval. GATE A runs BEFORE gate-b-forward.sql.
--
-- Atomicity: all checks and the single UPDATE live in ONE DO statement. A DO statement is
-- atomic on its own, so a failed check writes nothing even where the surrounding
-- BEGIN/COMMIT is not honoured (the Lovable SQL editor does not guarantee one transaction
-- for a multi-statement script). Timeouts are repeated inside the block for the same reason.
--
-- Changes exactly: title, content, summary, meta_title, meta_description, faq_json,
-- pros_cons_json, schema_json on three rows. entity_a, entity_b, published, slug, id,
-- created_at, entity_a_id, entity_b_id, embedding and embedded_at are not written.
-- The existing trigger trg_comparison_updated sets updated_at = now(); it is not disabled.
-- Embeddings: the block requires embedding IS NULL and embedded_at IS NULL on the three
-- rows (true in production on 8 Dec 2026), so no stale vector can survive the update.
-- Idempotent: a second run against the verified end state changes zero rows.
--
-- OUTPUT TO KEEP: three lines "SEO09C_A_POSTOP <slug> <row token> <updated_at UTC>". They are the
-- exact post-operative baseline; gate-a-rollback.sql refuses to run without these three row tokens.
--
-- Serialisation is identical to gate-b-forward.sql / gate-b-rollback.sql (verified by test):
--   content hash = sha256 over an explicit JSONB object with named fields;
--   row token    = sha256 over to_jsonb(row), every column by name; TimeZone = UTC.
--   "pre" = production content before GATE A, "h" = approved GATE A content (the GATE B baseline).

BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SET LOCAL TimeZone = 'UTC';

DO $seo09c$
DECLARE
  tgt CONSTANT jsonb := '[
    {"id":"a065b96d-a1d9-4dc9-b4de-595232e5ce71","slug":"chatgpt-vs-claude","pre":"d662111ddee547e5f9ff40acd541b217db2346fb659bee694bd1c738da083a16","h":"978a490dcc2d2df4ef3dcd20a885d451c9e26b907524d2a253d6ad2282b69e8f"},
    {"id":"c74c4327-647d-4f68-8d3f-f0f4d1d1654d","slug":"nvidia-vs-amd","pre":"f1edfedb5bcfdac9e97ad4396f565aeddc67959ef99748c9fb453691f80afda9","h":"486b47e8083a0cdcb38d061a8ac34a8a23cff74cb471687b2732bc2d26577976"},
    {"id":"0e8ac83f-32e1-4982-b401-dfca98b71702","slug":"openai-vs-anthropic","pre":"c256a1c0562324571df267696cf4f9b453d60b2a7e9e8406fcd7ab7e7d681e05","h":"37710c6137e364fe0f6f2551d83ec875de36482acf81392142c285264ebbe82c"}
  ]';
  vals CONSTANT jsonb := $seo09c_data$[
{
"id": "a065b96d-a1d9-4dc9-b4de-595232e5ce71",
"title": "ChatGPT vs Claude: En faglig sammenligning",
"content": "## Oversikt\n\nChatGPT er OpenAIs KI-assistent, og Claude er Anthropics. Begge finnes som forbrukertjenester med gratisnivå og betalte abonnementer, som bedriftsprodukter og som API for utviklere. Modellutvalget endres ofte hos begge. Denne sammenligningen beskriver derfor det leverandørene selv oppga da kildene ble kontrollert 8. desember 2026, og bør leses med den datoen i mente.\n\n## Sentrale forskjeller\n\n### Modeller\n\nOpenAI oppgir at ChatGPT bruker GPT-6-familien, med oppdateringen GPT-6.2 for nivåene Instant og Thinking, og at tilgjengelige modeller og tenkenivåer avhenger av abonnement og arbeidsområde. Ifølge OpenAIs hjelpesider er GPT-5.6 Luna i ferd med å bli standardmodell for Free og Go, mens GPT-6 Pro bare vises for kontoer som har tilgang til Pro-nivået.\n\nAnthropic lister fire gjeldende modeller: Claude Fable 5.2, Claude Opus 5.5, Claude Sonnet 5.5 og Claude Haiku 5.5. Anthropic anbefaler Opus 5.5 som utgangspunkt for de fleste oppgaver, og Fable 5.2 for krevende resonnering og langvarige oppgaver.\n\n### Kontekstvindu\n\nKontekstvinduet er hvor mye tekst modellen kan forholde seg til på én gang. For ChatGPT-abonnementene oppgir OpenAIs prisside et samlet kontekstvindu for resonneringsmodellene på 256 000 tokens for Go og Plus, og 400 000 tokens for Pro. For gratisnivået oppgis det at vinduet varierer.\n\nAnthropic oppgir et kontekstvindu på 1 million tokens for alle de fire gjeldende modellene i API-et. Anthropic opplyser samtidig at chat-grensesnitt som claude.ai kan håndtere vinduet rullerende, slik at det eldste innholdet faller ut først. OpenAI API er et eget produkt, atskilt fra ChatGPT-abonnementene. OpenAIs offentlige API-dokumentasjon oppgir et kontekstvindu på 1 050 000 tokens for GPT-6.2 Astra. Tall for abonnement og tall for API gjelder ulike flater og kan ikke sammenlignes direkte.\n\n### Funksjoner\n\nOpenAIs prisside lister blant annet bildegenerering, talesamtaler, dyp research, minne, prosjekter, planlagte oppgaver, egendefinerte GPT-er og kodeverktøyet Codex. Omfanget øker med abonnementsnivået.\n\nAnthropic omtaler blant annet verktøyene Claude Code og Cowork, i tillegg til koblinger mot eksterne tjenester. Marketrends har ikke gjort en fullstendig sammenligning funksjon for funksjon, og manglende omtale her betyr ikke at en funksjon mangler.\n\n### Bruk av data til trening\n\nReglene avhenger av hvilket produkt og hvilken kontotype som brukes. Under er det skilt mellom forbrukerprodukter, bedriftsprodukter og API, og mellom ordinær modelltrening og bruk til sikkerhetsformål. Kildene beskriver ikke regionale forskjeller, og innstillingene bør kontrolleres i egen konto.\n\n**ChatGPT for enkeltpersoner.** OpenAI opplyser at innhold fra tjenester for enkeltpersoner, der kilden nevner Free, Plus og Pro, kan brukes til å trene modellene. Brukeren kan velge det bort ved å slå av innstillingen «Improve the model for everyone» eller gjennom OpenAIs personvernportal. Midlertidige samtaler brukes ikke til modellforbedring så lenge de forblir midlertidige. Gir brukeren tilbakemelding på et svar, kan hele den tilhørende samtalen brukes, også når trening er valgt bort.\n\n**ChatGPT Business, Enterprise og Edu.** OpenAI oppgir at inndata og utdata ikke brukes til å forbedre modellene som standard. Tilbakemelding på svar gir her ikke rett til trening på samtalen, med mindre organisasjonen har inngått en egen avtale om det.\n\n**OpenAI API.** Ifølge OpenAIs API-dokumentasjon brukes ikke data sendt til API-et til å trene eller forbedre modellene, med mindre kunden uttrykkelig velger å dele data. Sikkerhet er behandlet separat: Logger for misbruksovervåking kan inneholde kundeinnhold og lagres som standard i inntil 30 dager. OpenAI opplyser dessuten at innhold fra et begrenset utvalg API-kunder kan brukes til å trene sikkerhetsklassifikatorer og til sikkerhetsevalueringer, og at dette er atskilt fra trening av grunnmodellene. Kunder kan søke om ordninger som holder kundeinnhold utenfor disse loggene.\n\n**Claude for forbrukere.** Anthropic opplyser at samtaler og kodeøkter på forbrukerkontoer (Free, Pro og Max, også når slike kontoer bruker Claude Code) brukes til modellforbedring dersom brukeren har valgt å tillate det, eller på annen måte uttrykkelig har meldt seg på. Samtaler som flagges for sikkerhetsgjennomgang, kan brukes til å forbedre Anthropics evne til å avdekke og håndheve brudd på bruksvilkårene, blant annet til å trene modeller for selskapets sikkerhetsteam. Inkognitosamtaler brukes ikke til modellforbedring. Tilbakemelding med tommel opp eller ned lagres sammen med samtalen i inntil fem år og kan brukes til trening.\n\n**Claude for Work og Anthropic API.** Anthropic oppgir at inndata og utdata fra kommersielle produkter ikke brukes til modelltrening som standard. Unntaket er når kunden uttrykkelig sender inn tilbakemelding eller feilrapporter, eller på annen måte tillater bruk. Eiere av Team- og Enterprise-abonnement kan slå av muligheten for tilbakemelding.\n\n**Bedriftsavtaler.** For bedriftsprodukter og API reguleres databehandlingen av avtalen med leverandøren. Begge viser til egne vilkår og personvernsider for bedriftskunder. Hvor data lagres og behandles, er ikke kontrollert her og må avklares i avtalen.\n\n## Bruksområder\n\n1. **Lange dokumenter og store kodebaser:** Kontekstvinduet avgjør hvor mye som får plass. Kontroller grensen for det abonnementet eller den API-modellen du faktisk bruker, siden tallene varierer mellom nivåene.\n2. **Programmering:** Begge leverandørene har egne kodeverktøy, Codex hos OpenAI og Claude Code hos Anthropic. Marketrends har ikke funnet uavhengige målinger som gir grunnlag for å kåre en vinner.\n3. **Sammensatt arbeid i én app:** ChatGPT samler bilde, tale, research og planlagte oppgaver i samme abonnement.\n\n## Norsk kontekst\n\nPersonvernregelverket gjelder når KI-tjenester brukes til å behandle personopplysninger. For norske virksomheter er det derfor avgjørende hvilken kontotype som brukes. Forbrukerkontoer, bedriftsprodukter og API har ulike regler for trening hos begge leverandørene. Bruk gjennom en privat konto følger vilkårene for forbrukerproduktet, ikke virksomhetens avtale.\n\nMarketrends har ikke funnet uavhengig dokumentasjon som rangerer tjenestene på norsk språk. Anthropic oppgir at modellene har flerspråklige evner, men ingen av kildene som er kontrollert her, måler kvaliteten på norsk. Virksomheter bør teste begge på egne oppgaver.\n\n## Konklusjon\n\nDet finnes ikke grunnlag i kildene for å utpeke en samlet vinner. De dokumenterbare forskjellene gjelder reglene for bruk av forbrukersamtaler til trening, hvordan kontekstvinduet er oppgitt, og hvilke funksjoner som følger med abonnementet. For virksomheter er valget av kontotype og avtale viktigere enn valget av modell.\n\n## Kilder\n\nKontrollert 8. desember 2026.\n\n- OpenAI Help Center: «GPT-6 and other models in ChatGPT», https://help.openai.com/en/articles/20001354-gpt-6-and-other-models-in-chatgpt\n- OpenAI: prisside for ChatGPT, https://chatgpt.com/pricing/\n- OpenAI Help Center: «How your data is used to improve model performance», https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance\n- OpenAI Help Center: «Data controls in ChatGPT», https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt\n- OpenAI: modellkatalog i API-dokumentasjonen, https://developers.openai.com/api/docs/models\n- OpenAI: «Your data» i API-dokumentasjonen, https://developers.openai.com/api/docs/guides/your-data\n- Anthropic: «Models overview», https://platform.claude.com/docs/en/models/overview\n- Anthropic: «Context windows», https://platform.claude.com/docs/en/build-with-claude/context-windows\n- Anthropic Privacy Center: «Is my data used for model training?» for forbrukerprodukter, https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training\n- Anthropic Privacy Center: «Is my data used for model training?» for kommersielle produkter, https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training",
"summary": "ChatGPT fra OpenAI og Claude fra Anthropic er to av de mest brukte KI-assistentene. Sammenligningen ser på modeller, kontekstvindu, funksjoner og bruk av data til trening for forbrukerprodukter, bedriftsprodukter og API, slik leverandørene selv beskriver det per desember 2026.",
"meta_title": "ChatGPT vs Claude: Funksjoner, sikkerhet og bruksområder",
"meta_description": "ChatGPT og Claude sammenlignet: modeller, kontekstvindu, funksjoner og hvordan samtaledata brukes til trening. Basert på leverandørenes egne sider.",
"faq_json": [
{
"q": "Hvilke modeller bruker ChatGPT og Claude?",
"a": "Per 8. desember 2026 oppgir OpenAI at ChatGPT bruker GPT-6-familien, med GPT-6.2 for nivåene Instant og Thinking, og at utvalget avhenger av abonnement. Anthropic lister Claude Fable 5.2, Opus 5.5, Sonnet 5.5 og Haiku 5.5 som gjeldende modeller. Utvalget endres ofte hos begge."
},
{
"q": "Brukes samtalene mine til å trene modellene?",
"a": "Det avhenger av produktet. OpenAI oppgir at innhold fra ChatGPT for enkeltpersoner kan brukes til trening, og at brukeren kan velge det bort. Anthropic oppgir at forbrukersamtaler i Claude brukes når brukeren har tillatt det, og at samtaler flagget for sikkerhetsgjennomgang kan brukes til sikkerhetsformål. Bedriftsprodukter og API hos begge brukes ikke til modelltrening som standard."
},
{
"q": "Hvor store dokumenter kan de håndtere?",
"a": "For ChatGPT-abonnementene oppgir OpenAI et samlet kontekstvindu for resonneringsmodellene på 256 000 tokens for Go og Plus og 400 000 tokens for Pro. I OpenAI API oppgis 1 050 000 tokens for GPT-6.2 Astra. Anthropic oppgir 1 million tokens for de gjeldende modellene i API-et, men opplyser at chat-appen kan håndtere vinduet rullerende. Tall for abonnement og API kan ikke sammenlignes direkte."
},
{
"q": "Hvilken er best på norsk?",
"a": "Marketrends har ikke funnet uavhengig dokumentasjon som rangerer tjenestene på norsk. Anthropic oppgir at modellene har flerspråklige evner, men kildene måler ikke kvaliteten på norsk. Test begge på egne oppgaver før du velger."
}
],
"pros_cons_json": {
"a_pros": [
"Samler bildegenerering, tale, dyp research, prosjekter og planlagte oppgaver i samme app",
"Gratisnivå og flere betalte abonnementsnivåer",
"ChatGPT Business, Enterprise og Edu samt OpenAI API brukes ikke til modellforbedring som standard"
],
"a_cons": [
"Innhold fra tjenester for enkeltpersoner kan brukes til trening med mindre brukeren velger det bort",
"Tilgjengelige modeller og kontekstvindu varierer med abonnement"
],
"b_pros": [
"Alle fire gjeldende API-modeller har et kontekstvindu på 1 million tokens",
"På forbrukerkontoer brukes samtaler til modellforbedring når brukeren har tillatt det",
"Claude for Work og Anthropic API brukes ikke til modelltrening som standard"
],
"b_cons": [
"Forbrukersamtaler som flagges for sikkerhetsgjennomgang, kan brukes til sikkerhetsformål, blant annet trening av modeller for sikkerhetsteamet",
"Chat-appen kan håndtere kontekstvinduet rullerende, så API-grensen gjelder ikke nødvendigvis der"
]
},
"schema_json": {
"@context": "https://schema.org",
"@type": "FAQPage",
"mainEntity": [
{
"@type": "Question",
"name": "Hvilke modeller bruker ChatGPT og Claude?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Per 8. desember 2026 oppgir OpenAI at ChatGPT bruker GPT-6-familien, med GPT-6.2 for nivåene Instant og Thinking, og at utvalget avhenger av abonnement. Anthropic lister Claude Fable 5.2, Opus 5.5, Sonnet 5.5 og Haiku 5.5 som gjeldende modeller. Utvalget endres ofte hos begge."
}
},
{
"@type": "Question",
"name": "Brukes samtalene mine til å trene modellene?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Det avhenger av produktet. OpenAI oppgir at innhold fra ChatGPT for enkeltpersoner kan brukes til trening, og at brukeren kan velge det bort. Anthropic oppgir at forbrukersamtaler i Claude brukes når brukeren har tillatt det, og at samtaler flagget for sikkerhetsgjennomgang kan brukes til sikkerhetsformål. Bedriftsprodukter og API hos begge brukes ikke til modelltrening som standard."
}
},
{
"@type": "Question",
"name": "Hvor store dokumenter kan de håndtere?",
"acceptedAnswer": {
"@type": "Answer",
"text": "For ChatGPT-abonnementene oppgir OpenAI et samlet kontekstvindu for resonneringsmodellene på 256 000 tokens for Go og Plus og 400 000 tokens for Pro. I OpenAI API oppgis 1 050 000 tokens for GPT-6.2 Astra. Anthropic oppgir 1 million tokens for de gjeldende modellene i API-et, men opplyser at chat-appen kan håndtere vinduet rullerende. Tall for abonnement og API kan ikke sammenlignes direkte."
}
},
{
"@type": "Question",
"name": "Hvilken er best på norsk?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Marketrends har ikke funnet uavhengig dokumentasjon som rangerer tjenestene på norsk. Anthropic oppgir at modellene har flerspråklige evner, men kildene måler ikke kvaliteten på norsk. Test begge på egne oppgaver før du velger."
}
}
]
}
},
{
"id": "c74c4327-647d-4f68-8d3f-f0f4d1d1654d",
"title": "Nvidia vs AMD: En faglig sammenligning",
"content": "## Oversikt\n\nNvidia og Advanced Micro Devices (AMD) utvikler begge grafikkprosessorer (GPU-er) og komplette systemer til datasentre som trener og kjører KI-modeller. Selskapene konkurrerer også om PC-grafikk, og AMD selger i tillegg prosessorer (CPU-er) til servere og PC-er.\n\nStørrelsesforskjellen er betydelig. Nvidia rapporterte en omsetning på 115,8 milliarder dollar for tredje kvartal i regnskapsåret 2027, som ble avsluttet 25. oktober 2026. Av dette kom 107,6 milliarder dollar fra datasentre, en økning på 110 prosent fra samme kvartal året før. AMD rapporterte en omsetning på 13,4 milliarder dollar for tredje kvartal 2026. Datasentersegmentet sto for 8,5 milliarder dollar, en økning på 97 prosent fra året før.\n\nTallene gjelder ulike regnskapsperioder og ulike segmentdefinisjoner. De viser størrelsesforholdet mellom selskapene, men er ikke markedsandeler. Marketrends har ikke funnet en primærkilde som dokumenterer markedsandeler for AI-brikker, og oppgir derfor ingen.\n\n## Sentrale forskjeller\n\n### Plattformer for AI-datasentre\n\nNvidia oppgir at plattformen Vera Rubin er i full produksjon, og meldte i kvartalsrapporten at selskapet har begynt å levere racksystemet Vera Rubin NVL72. Systemet samler 72 Rubin-GPU-er og 36 Vera-CPU-er i ett rack. Forgjengeren Blackwell er ikke lenger en kommende arkitektur, men den plattformen Nvidia selv sammenligner Vera Rubin med.\n\nAMD selger Instinct MI400-serien og racksystemet Helios. Helios samler 72 Instinct MI455X- eller MI450X-GPU-er med EPYC-prosessorer med kodenavnet «Venice». AMD oppga i kvartalsrapporten at veksten i datasentersegmentet var drevet av EPYC-prosessorer og lanseringen av Instinct MI450-serien.\n\n### Programvare\n\nNvidia leverer sin egen utviklingsplattform, CUDA, med tilhørende CUDA-X-biblioteker for GPU-akselererte applikasjoner. AMD beskriver ROCm som en åpen programvarestabel med programmeringsmodeller, kompilatorer, biblioteker og kjøremiljøer for AMD-GPU-er, og tilbyr verktøyet HIP for å tilpasse eksisterende GPU-applikasjoner til AMD-maskinvare.\n\n### Sammenkobling og standarder\n\nAMD oppgir at Helios er bygget på åpne industristandarder, blant annet OCP Open Rack Wide, Ultra Accelerator Link (UALink) og Ultra Ethernet. Nvidia bruker sine egne teknologier NVLink, Quantum-X800 InfiniBand og Spectrum-X Ethernet i Vera Rubin NVL72.\n\n### Rapporterte tall, egne påstander og uavhengige målinger\n\nOpplysningene i denne sammenligningen er av tre ulike slag, og de har ulik vekt:\n\n- **Rapporterte regnskapstall:** Omsetning og segmenttall er hentet fra selskapenes kvartalsrapporter. Tallene er urevidert kvartalsrapportering og gjelder ulike regnskapsperioder.\n- **Selskapenes egne ytelsespåstander:** AMD omtaler Helios som den kraftigste KI-infrastrukturen i rackskala. Nvidia oppgir at Vera Rubin gir flere tokens per watt og lavere kostnad per token enn Blackwell. Dette er markedsføring fra produsentene selv.\n- **Uavhengige benchmarkresultater:** Marketrends har ikke kontrollert uavhengige målinger som sammenligner systemene på likt grunnlag, og gjengir derfor ingen.\n\nSelskapene rangeres av den grunn ikke på ytelse, pris eller energieffektivitet.\n\n## Bruksområder\n\n1. **Trening og kjøring av store KI-modeller:** Begge selskapene retter racksystemene sine mot dette markedet. Nvidia oppgir at Vera Rubin-rack er i drift hos blant andre CoreWeave, Google Cloud, Microsoft Azure, Oracle Cloud Infrastructure og Nebius. AMD viser til strategiske samarbeid med blant andre Anthropic, Meta, Microsoft, OpenAI og Oracle Cloud Infrastructure.\n2. **Server-CPU-er:** AMD selger EPYC-prosessorer til datasentre. Nvidia har egne Vera-CPU-er som inngår i Vera Rubin-plattformen.\n3. **PC-grafikk og spill:** Nvidia rapporterte 9,8 milliarder dollar i segmentet Graphics i kvartalet. AMDs segment Client and Gaming omsatte for 3,7 milliarder dollar, ned 8 prosent fra året før. Denne sammenligningen vurderer ikke enkeltprodukter for spill.\n\n## Norsk kontekst\n\nStatens pensjonsfond utland er eier i begge selskapene. Ifølge Norges Bank Investment Managements beholdningsoversikt per 30. juni 2026 var investeringen i Nvidia verdt 612 010 222 138 kroner, som tilsvarte en eierandel på 1,28 prosent. Investeringen i AMD var verdt 122 277 654 784 kroner, en eierandel på 1,30 prosent. Nvidia var fondets største aksjeinvestering målt i markedsverdi, og AMD var nummer 15. Tallene er markedsverdier på rapporteringstidspunktet og endrer seg med kursene.\n\nMarketrends har ikke dokumentasjon for hvordan norske virksomheter anskaffer slik maskinvare, og beskriver derfor ikke det. Racksystemene tilbys blant annet gjennom skyleverandørene som er nevnt over. Hvilken maskinvare som er tilgjengelig, og på hvilke vilkår, må kontrolleres hos den enkelte leverandøren.\n\n## Konklusjon\n\nNvidia er klart størst målt i rapportert datasenteromsetning, og leverer maskinvare, sammenkobling og programvare som én plattform. AMD vokser raskt fra et lavere nivå, har en bredere portefølje med både CPU-er og GPU-er, og bygger på åpne standarder og åpen programvare. Hvem som gir best ytelse eller lavest kostnad, kan ikke avgjøres ut fra selskapenes egne tall.\n\n## Kilder\n\nKontrollert 8. desember 2026.\n\n- NVIDIA: «NVIDIA Announces Financial Results for Third Quarter Fiscal 2027», 17. november 2026, https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027\n- NVIDIA: CFO-kommentar til samme kvartal (inntekter per segment), https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27pr.htm\n- NVIDIA: produktside for Vera Rubin-plattformen, https://www.nvidia.com/en-us/data-center/technologies/rubin/\n- NVIDIA: CUDA Toolkit, https://developer.nvidia.com/cuda-toolkit\n- NVIDIA: CUDA-X, https://www.nvidia.com/en-us/technologies/cuda-x/\n- AMD: «AMD Reports Third Quarter 2026 Financial Results», 3. november 2026, https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results\n- AMD: kvartalspresentasjon for tredje kvartal 2026 (strategiske samarbeid), https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000188/attachments/AMD_Q3_2026_Earnings_Slides_FINAL.pdf\n- AMD: produktside for Instinct MI400, https://www.amd.com/en/products/accelerators/instinct/mi400.html\n- AMD: produktside for Helios, https://www.amd.com/en/products/rackscale-solutions/helios.html\n- AMD: produktside for ROCm, https://www.amd.com/en/products/software/rocm.html\n- Norges Bank Investment Management: beholdningsoversikt per 30. juni 2026, https://www.nbim.no/no/beholdningene/",
"summary": "Nvidia og AMD leverer begge prosessorer og systemer til AI-datasentre, men med svært ulik størrelse og ulik strategi. Sammenligningen bygger på selskapenes egne kvartalsrapporter og produktsider, og skiller mellom rapporterte regnskapstall, selskapenes egne ytelsespåstander og uavhengige målinger.",
"meta_title": "Nvidia vs AMD: AI-brikker, teknologi og markedsposisjon",
"meta_description": "Nvidia og AMD sammenlignet: plattformer for AI-datasentre, programvare, rapporterte inntekter og Oljefondets eierandeler per 30. juni 2026.",
"faq_json": [
{
"q": "Hvem er størst innen AI-brikker, Nvidia eller AMD?",
"a": "Målt i rapportert datasenteromsetning er Nvidia klart størst. Nvidia rapporterte 107,6 milliarder dollar fra datasentre i kvartalet som ble avsluttet 25. oktober 2026, mens AMD rapporterte 8,5 milliarder dollar i datasentersegmentet for tredje kvartal 2026. Tallene gjelder ulike perioder og segmentdefinisjoner, og er ikke markedsandeler."
},
{
"q": "Hva er forskjellen på CUDA og ROCm?",
"a": "CUDA er Nvidias egen utviklingsplattform for GPU-akselererte applikasjoner, med tilhørende CUDA-X-biblioteker. ROCm er AMDs åpne programvarestabel for AMD-GPU-er. AMD tilbyr verktøyet HIP for å tilpasse eksisterende GPU-applikasjoner til AMD-maskinvare."
},
{
"q": "Hva er Vera Rubin og Helios?",
"a": "Begge er komplette racksystemer for KI. Nvidias Vera Rubin NVL72 samler 72 Rubin-GPU-er og 36 Vera-CPU-er. AMDs Helios samler 72 Instinct MI455X- eller MI450X-GPU-er med EPYC-prosessorer."
},
{
"q": "Hvor mye har Oljefondet investert i Nvidia og AMD?",
"a": "Per 30. juni 2026 oppga Norges Bank Investment Management en markedsverdi på 612 010 222 138 kroner i Nvidia, en eierandel på 1,28 prosent, og 122 277 654 784 kroner i AMD, en eierandel på 1,30 prosent. Nvidia var fondets største aksjeinvestering og AMD nummer 15. Verdiene endrer seg med aksjekursene."
}
],
"pros_cons_json": {
"a_pros": [
"Klart størst rapportert datasenteromsetning: 107,6 milliarder dollar i tredje kvartal i regnskapsåret 2027",
"Vera Rubin-plattformen er i produksjon og i drift hos flere store skyleverandører",
"Leverer maskinvare, sammenkobling og programvaren CUDA som én plattform"
],
"a_cons": [
"Rundt 93 prosent av kvartalsomsetningen kom fra datasentre, altså høy avhengighet av ett marked",
"Sammenkoblingen i Vera Rubin NVL72 bygger på Nvidias egne teknologier",
"Påstandene om ytelse og kostnad er selskapets egne. Uavhengige målinger er ikke kontrollert her"
],
"b_pros": [
"Datasenteromsetningen vokste 97 prosent fra året før i tredje kvartal 2026",
"Helios og ROCm bygger på åpne industristandarder og åpen programvare",
"Bred portefølje med både server-CPU-er (EPYC) og GPU-er (Instinct)"
],
"b_cons": [
"Langt lavere datasenteromsetning enn Nvidia: 8,5 milliarder dollar i kvartalet",
"Segmentet Client and Gaming falt 8 prosent fra året før",
"Påstandene om ytelse er selskapets egne. Uavhengige målinger er ikke kontrollert her"
]
},
"schema_json": {
"@context": "https://schema.org",
"@type": "FAQPage",
"mainEntity": [
{
"@type": "Question",
"name": "Hvem er størst innen AI-brikker, Nvidia eller AMD?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Målt i rapportert datasenteromsetning er Nvidia klart størst. Nvidia rapporterte 107,6 milliarder dollar fra datasentre i kvartalet som ble avsluttet 25. oktober 2026, mens AMD rapporterte 8,5 milliarder dollar i datasentersegmentet for tredje kvartal 2026. Tallene gjelder ulike perioder og segmentdefinisjoner, og er ikke markedsandeler."
}
},
{
"@type": "Question",
"name": "Hva er forskjellen på CUDA og ROCm?",
"acceptedAnswer": {
"@type": "Answer",
"text": "CUDA er Nvidias egen utviklingsplattform for GPU-akselererte applikasjoner, med tilhørende CUDA-X-biblioteker. ROCm er AMDs åpne programvarestabel for AMD-GPU-er. AMD tilbyr verktøyet HIP for å tilpasse eksisterende GPU-applikasjoner til AMD-maskinvare."
}
},
{
"@type": "Question",
"name": "Hva er Vera Rubin og Helios?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Begge er komplette racksystemer for KI. Nvidias Vera Rubin NVL72 samler 72 Rubin-GPU-er og 36 Vera-CPU-er. AMDs Helios samler 72 Instinct MI455X- eller MI450X-GPU-er med EPYC-prosessorer."
}
},
{
"@type": "Question",
"name": "Hvor mye har Oljefondet investert i Nvidia og AMD?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Per 30. juni 2026 oppga Norges Bank Investment Management en markedsverdi på 612 010 222 138 kroner i Nvidia, en eierandel på 1,28 prosent, og 122 277 654 784 kroner i AMD, en eierandel på 1,30 prosent. Nvidia var fondets største aksjeinvestering og AMD nummer 15. Verdiene endrer seg med aksjekursene."
}
}
]
}
},
{
"id": "0e8ac83f-32e1-4982-b401-dfca98b71702",
"title": "OpenAI vs Anthropic: En faglig sammenligning",
"content": "## Oversikt\n\nOpenAI står bak ChatGPT og GPT-modellene. Anthropic står bak Claude. Begge selger modellene som forbrukertjenester, bedriftsprodukter og API. Forskjellene som kan dokumenteres, gjelder først og fremst selskapsstruktur, eierskap og kapital, hvor modellene er tilgjengelige, og hvordan kundedata brukes. Kildene ble kontrollert 8. desember 2026.\n\n## Sentrale forskjeller\n\n### Selskapsstruktur\n\nOpenAI ble stiftet i 2015 som en ideell organisasjon. Etter omstruktureringen som ble kunngjort 28. oktober 2025, heter den ideelle organisasjonen OpenAI Foundation. Den kontrollerer det kommersielle selskapet OpenAI Group PBC, som er et såkalt public benefit corporation. Stiftelsen utnevner styret i det kommersielle selskapet. OpenAI er ikke børsnotert.\n\nAnthropic, PBC er også et public benefit corporation, og ble børsnotert i november 2026. A-aksjene ble tatt opp til handel på Nasdaq Global Select Market 19. november 2026 under tickeren ANT.\n\n### Eierskap og partnere hos OpenAI\n\nMicrosoft opplyste i forbindelse med omstruktureringen 28. oktober 2025 at selskapet hadde en eierpost i OpenAI Group PBC på rundt 27 prosent, verdsatt til omtrent 135 milliarder dollar på det tidspunktet. Avtalen mellom selskapene ble endret 27. april 2026. Ifølge den endrede avtalen er Microsoft fortsatt en stor aksjonær, og Microsofts lisens til OpenAIs modeller og produkter gjelder til og med 2032, men lisensen er ikke lenger eksklusiv. Microsoft betaler ikke lenger inntektsandel til OpenAI, mens OpenAIs betalinger av inntektsandel til Microsoft fortsetter til og med 2030, med et samlet tak. Kunngjøringen fra april 2026 oppgir ingen oppdatert eierandel.\n\n### Børsnotering og kapital hos Anthropic\n\nAnthropic prissatte børsnoteringen til 83 dollar per aksje. Ifølge selskapets melding om gjennomføringen 20. november 2026 omfattet emisjonen 1 127 000 000 A-aksjer, medregnet tilretteleggernes overtildelingsopsjon, som ble utøvd fullt ut. Tallene bør holdes fra hverandre:\n\n- Samlet bruttoproveny fra børsnoteringen var om lag 93,5 milliarder dollar.\n- Av dette gikk om lag 91,6 milliarder dollar til Anthropic, for 1 103 351 354 nye aksjer.\n- Resten gjaldt 23 648 646 aksjer solgt av eksisterende aksjonærer. Det provenyet gikk til selgerne, ikke til selskapet.\n- I en samtidig rettet emisjon solgte Anthropic 313 253 007 N-aksjer til AMD, Broadcom, Google, Micron, Microsoft, Nvidia og TSMC Partners for om lag 26,0 milliarder dollar.\n- Samlet bruttoproveny fra børsnoteringen og den rettede emisjonen var om lag 119,5 milliarder dollar.\n\nAlle beløpene er brutto, før tilretteleggerhonorarer og andre kostnader. Selskapets egen kapitalinnhenting var altså om lag 91,6 milliarder dollar fra børsnoteringen og om lag 26,0 milliarder dollar fra den rettede emisjonen.\n\nFør børsnoteringen hentet Anthropic 30 milliarder dollar i februar 2026 og 65 milliarder dollar i mai 2026 i private emisjoner. Verdsettelsene fra disse rundene er historiske og sier ikke noe om dagens markedsverdi, som nå følger aksjekursen. Marketrends oppgir derfor ingen markedsverdi.\n\nAnthropic oppga i mai 2026 at den løpende årlige inntektstakten hadde passert 47 milliarder dollar. Det er selskapets eget tall fra før børsnoteringen, ikke et revidert regnskapstall. Selskapet sendte inn registreringsdokument (S-1) til det amerikanske finanstilsynet SEC 26. oktober 2026. Marketrends har ikke gjennomgått regnskapstallene i prospektet og gjengir dem derfor ikke. Det er heller ikke kontrollert et tilsvarende tall fra OpenAI, og selskapene rangeres ikke etter inntekter.\n\n### Skytilgjengelighet\n\nEtter avtaleendringen 27. april 2026 er Microsoft fortsatt OpenAIs primære skypartner, og OpenAIs produkter skal lanseres først på Azure, med mindre Microsoft ikke kan og velger ikke å støtte de nødvendige egenskapene. Samtidig kan OpenAI nå tilby alle sine produkter til kunder gjennom en hvilken som helst skyleverandør. Azure har altså ikke lenger enerett. Amazon opplyser at OpenAI-modellen GPT-6 Astra har vært allment tilgjengelig i Amazon Bedrock siden 8. september 2026. Om OpenAIs modeller tilbys hos andre skyleverandører, er ikke kontrollert.\n\nAnthropic oppga i februar 2026 at Claude er tilgjengelig hos de tre største skyplattformene: Amazon Web Services (Bedrock), Google Cloud og Microsoft Azure (Foundry). Anthropics modelloversikt lister fortsatt egne modell-ID-er for disse tre plattformene. Selskapet oppgir også at Claude trenes og kjøres på flere typer maskinvare: AWS Trainium, Google TPU-er og Nvidia-GPU-er.\n\n### Modeller\n\nOpenAIs offentlige API-dokumentasjon fremhever GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Terra og GPT-6 Luna. For GPT-6.2 Astra oppgir dokumentasjonen et kontekstvindu på 1 050 000 tokens. I ChatGPT oppgir OpenAI at GPT-6-familien brukes, og at utvalget avhenger av abonnement og arbeidsområde.\n\nAnthropic lister Claude Fable 5.2, Claude Opus 5.5, Claude Sonnet 5.5 og Claude Haiku 5.5 som gjeldende modeller, alle med et kontekstvindu på 1 million tokens i API-et.\n\nKildene er leverandørenes egne. Marketrends har ikke kontrollert uavhengige målinger og rangerer ikke modellkvalitet.\n\n### Kundedata\n\nFor API-ene er utgangspunktet likt. OpenAI oppgir at data sendt til API-et ikke brukes til å trene eller forbedre modellene med mindre kunden uttrykkelig velger det. Anthropic oppgir at inndata og utdata fra kommersielle produkter, blant dem Claude for Work og API-et, ikke brukes til modelltrening som standard. Hos begge finnes det unntak og tilleggsbehandling knyttet til sikkerhet og tilbakemeldinger.\n\nFor forbrukertjenestene er opplysningene ulike. OpenAI oppgir at innhold fra tjenester for enkeltpersoner kan brukes til å trene modellene, og at brukeren kan velge det bort. Anthropic oppgir at forbrukersamtaler brukes til modellforbedring når brukeren har valgt å tillate det, og at samtaler som flagges for sikkerhetsgjennomgang, kan brukes til å forbedre selskapets evne til å avdekke og håndheve brudd på bruksvilkårene. Detaljene står i sammenligningen av ChatGPT og Claude.\n\n## Bruksområder\n\n1. **Virksomheter som bruker Microsoft Azure:** Azure er OpenAIs primære skyplattform, og Claude er tilgjengelig der gjennom Foundry.\n2. **Virksomheter på AWS:** Claude er tilgjengelig gjennom Bedrock, og Amazon opplyser at GPT-6 Astra er allment tilgjengelig samme sted.\n3. **Virksomheter på Google Cloud:** Claude er tilgjengelig. Tilgjengeligheten av OpenAIs modeller der er ikke kontrollert.\n4. **Forbrukere og småbedrifter:** Begge tilbyr abonnementer direkte. Innstillingene for bruk av samtaler til modellforbedring bør kontrolleres i egen konto.\n\n## Norsk kontekst\n\nFor norske virksomheter kan valget henge sammen med skyleverandøren de allerede har avtale med, siden tilgang, fakturering og databehandleravtale da kan følge det eksisterende kundeforholdet. Hvor data lagres og behandles, er ikke kontrollert i denne sammenligningen og må avklares i avtalen med den enkelte leverandøren.\n\nMarketrends har ikke funnet dokumentasjon for markedsposisjonen til noen av selskapene i Norge, og oppgir derfor ingen.\n\n## Konklusjon\n\nOpenAI og Anthropic har valgt ulike veier for struktur og finansiering. OpenAI er unotert, kontrolleres av en stiftelse og har Microsoft som stor aksjonær og primær skypartner, men uten enerett etter avtaleendringen i april 2026. Anthropic er børsnotert på Nasdaq siden november 2026 og selger Claude gjennom de tre største skyplattformene. Begge oppgir at API-data ikke brukes til modelltrening som standard, mens vilkårene for forbrukertjenestene er ulike. Kildene gir ikke grunnlag for å rangere modellkvalitet, inntekter eller markedsverdi.\n\n## Kilder\n\nKontrollert 8. desember 2026.\n\n- OpenAI: «Our structure», https://openai.com/our-structure/\n- OpenAI: «The next chapter of the Microsoft–OpenAI partnership», 28. oktober 2025, https://openai.com/index/next-chapter-of-microsoft-openai-partnership/\n- OpenAI: «The next phase of the Microsoft OpenAI partnership», 27. april 2026, https://openai.com/index/next-phase-of-microsoft-partnership/\n- Microsoft: «The next phase of the Microsoft OpenAI partnership», 27. april 2026, https://blogs.microsoft.com/blog/2026/04/27/the-next-phase-of-the-microsoft-openai-partnership/\n- Amazon: «GPT-6 Astra from OpenAI is now available on Amazon Bedrock», oppdatert 8. september 2026, https://www.aboutamazon.com/news/aws/bedrock-openai-models\n- OpenAI: modellkatalog i API-dokumentasjonen, https://developers.openai.com/api/docs/models\n- OpenAI: «Your data» i API-dokumentasjonen, https://developers.openai.com/api/docs/guides/your-data\n- OpenAI Help Center: «GPT-6 and other models in ChatGPT», https://help.openai.com/en/articles/20001354-gpt-6-and-other-models-in-chatgpt\n- OpenAI Help Center: «How your data is used to improve model performance», https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance\n- Anthropic: «Anthropic prices initial public offering», 18. november 2026, https://www.anthropic.com/news/anthropic-prices-initial-public-offering\n- Anthropic: melding om gjennomført børsnotering og rettet emisjon, 20. november 2026, https://www.anthropic.com/news/ipo-close\n- Anthropic: investorsider, https://investor.anthropic.com/\n- Anthropic: «Anthropic raises $30 billion in Series G funding at $380 billion post-money valuation», 12. februar 2026, https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation\n- Anthropic: «Anthropic raises $65B in Series H funding at $965B post-money valuation», 28. mai 2026, https://www.anthropic.com/news/series-h\n- Anthropic: «Models overview», https://platform.claude.com/docs/en/models/overview\n- Anthropic Privacy Center: «Is my data used for model training?» for kommersielle produkter, https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training\n- Anthropic Privacy Center: «Is my data used for model training?» for forbrukerprodukter, https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training",
"summary": "OpenAI og Anthropic utvikler to av de mest brukte familiene av store språkmodeller. Sammenligningen ser på selskapsstruktur, eierskap og kapital, skytilgjengelighet og datavilkår per desember 2026, basert på selskapenes egne kunngjøringer og dokumentasjon.",
"meta_title": "OpenAI vs Anthropic: Teknologi og forretningsmodeller",
"meta_description": "OpenAI og Anthropic sammenlignet: selskapsstruktur, børsnotering og kapital, skytilgjengelighet og datavilkår, basert på selskapenes egne kunngjøringer.",
"faq_json": [
{
"q": "Hvem eier OpenAI og Anthropic?",
"a": "OpenAI Group PBC er unotert og kontrolleres av den ideelle stiftelsen OpenAI Foundation. Microsoft er en stor aksjonær og oppga en eierpost på rundt 27 prosent 28. oktober 2025. Senere eierandel er ikke oppgitt i kildene. Anthropic, PBC er børsnotert på Nasdaq under tickeren ANT siden 19. november 2026."
},
{
"q": "Hvor mye hentet Anthropic i børsnoteringen?",
"a": "Introduksjonskursen var 83 dollar per aksje. Samlet bruttoproveny fra børsnoteringen var om lag 93,5 milliarder dollar, hvorav om lag 91,6 milliarder dollar gikk til selskapet og resten til eksisterende aksjonærer som solgte aksjer. En samtidig rettet emisjon ga om lag 26,0 milliarder dollar. Til sammen var bruttoprovenyet om lag 119,5 milliarder dollar."
},
{
"q": "Hvor kan modellene brukes i skyen?",
"a": "Microsoft Azure er OpenAIs primære skyplattform, men etter avtaleendringen 27. april 2026 kan OpenAI tilby produktene sine gjennom alle skyleverandører. Amazon opplyser at GPT-6 Astra har vært allment tilgjengelig i Amazon Bedrock siden 8. september 2026. Anthropic oppgir at Claude er tilgjengelig hos Amazon Web Services, Google Cloud og Microsoft Azure."
},
{
"q": "Trenes modellene på kundedata?",
"a": "Begge oppgir at data fra API-et ikke brukes til modelltrening som standard. For forbrukertjenester oppgir OpenAI at innhold kan brukes til trening og at brukeren kan velge det bort, mens Anthropic oppgir at samtaler brukes når brukeren har tillatt det. Hos begge finnes det egne regler for sikkerhetsgjennomgang og tilbakemeldinger."
},
{
"q": "Hvem er størst, OpenAI eller Anthropic?",
"a": "Kildene gir ikke et sammenlignbart grunnlag. Anthropic er børsnotert, og markedsverdien følger aksjekursen. OpenAI er unotert. Marketrends har ikke gjennomgått reviderte regnskapstall for noen av selskapene, og rangerer dem derfor ikke."
}
],
"pros_cons_json": {
"a_pros": [
"Kontrolleres av stiftelsen OpenAI Foundation, som utnevner styret i det kommersielle selskapet",
"Kan etter avtaleendringen 27. april 2026 tilby produktene gjennom alle skyleverandører, med Microsoft Azure som primær skypartner",
"Data sendt til API-et brukes ikke til modelltrening med mindre kunden velger det"
],
"a_cons": [
"Unotert selskap, og kildene oppgir ingen oppdatert eierandel for Microsoft etter oktober 2025",
"Innhold fra tjenester for enkeltpersoner kan brukes til trening med mindre brukeren velger det bort"
],
"b_pros": [
"Børsnotert på Nasdaq siden 19. november 2026, med om lag 91,6 milliarder dollar i bruttoproveny til selskapet fra børsnoteringen",
"Claude er tilgjengelig hos de tre største skyplattformene: AWS, Google Cloud og Microsoft Azure",
"Alle fire gjeldende API-modeller har et kontekstvindu på 1 million tokens"
],
"b_cons": [
"Oppgitt inntektstakt fra mai 2026 er selskapets eget tall, ikke et revidert regnskapstall",
"Flere investorer i den rettede emisjonen er også leverandører eller distributører, blant dem Google, Microsoft og Nvidia"
]
},
"schema_json": {
"@context": "https://schema.org",
"@type": "FAQPage",
"mainEntity": [
{
"@type": "Question",
"name": "Hvem eier OpenAI og Anthropic?",
"acceptedAnswer": {
"@type": "Answer",
"text": "OpenAI Group PBC er unotert og kontrolleres av den ideelle stiftelsen OpenAI Foundation. Microsoft er en stor aksjonær og oppga en eierpost på rundt 27 prosent 28. oktober 2025. Senere eierandel er ikke oppgitt i kildene. Anthropic, PBC er børsnotert på Nasdaq under tickeren ANT siden 19. november 2026."
}
},
{
"@type": "Question",
"name": "Hvor mye hentet Anthropic i børsnoteringen?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Introduksjonskursen var 83 dollar per aksje. Samlet bruttoproveny fra børsnoteringen var om lag 93,5 milliarder dollar, hvorav om lag 91,6 milliarder dollar gikk til selskapet og resten til eksisterende aksjonærer som solgte aksjer. En samtidig rettet emisjon ga om lag 26,0 milliarder dollar. Til sammen var bruttoprovenyet om lag 119,5 milliarder dollar."
}
},
{
"@type": "Question",
"name": "Hvor kan modellene brukes i skyen?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Microsoft Azure er OpenAIs primære skyplattform, men etter avtaleendringen 27. april 2026 kan OpenAI tilby produktene sine gjennom alle skyleverandører. Amazon opplyser at GPT-6 Astra har vært allment tilgjengelig i Amazon Bedrock siden 8. september 2026. Anthropic oppgir at Claude er tilgjengelig hos Amazon Web Services, Google Cloud og Microsoft Azure."
}
},
{
"@type": "Question",
"name": "Trenes modellene på kundedata?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Begge oppgir at data fra API-et ikke brukes til modelltrening som standard. For forbrukertjenester oppgir OpenAI at innhold kan brukes til trening og at brukeren kan velge det bort, mens Anthropic oppgir at samtaler brukes når brukeren har tillatt det. Hos begge finnes det egne regler for sikkerhetsgjennomgang og tilbakemeldinger."
}
},
{
"@type": "Question",
"name": "Hvem er størst, OpenAI eller Anthropic?",
"acceptedAnswer": {
"@type": "Answer",
"text": "Kildene gir ikke et sammenlignbart grunnlag. Anthropic er børsnotert, og markedsverdien følger aksjekursen. OpenAI er unotert. Marketrends har ikke gjennomgått reviderte regnskapstall for noen av selskapene, og rangerer dem derfor ikke."
}
}
]
}
}
]$seo09c_data$;
  n int;
  n_initial int;
  n_final int;
  changed int := 0;
  others_before text;
  others_after text;
  r record;
BEGIN
  -- Repeated here so they also hold if the block is sent as a single statement.
  PERFORM set_config('lock_timeout', '3s', true);
  PERFORM set_config('statement_timeout', '15s', true);
  PERFORM set_config('TimeZone', 'UTC', true);

  -- A1: lock the three rows in stable order.
  SELECT count(*) INTO n FROM (
    SELECT c.id FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.id
       FOR UPDATE
  ) locked;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C A1 failed: locked % of 3 rows', n; END IF;

  -- A2: exact id, slug, publication status; GATE B not applied; no embedding present.
  SELECT count(*) INTO n
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text) ON c.id = t.id
   WHERE c.slug = t.slug AND c.published;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C A2 failed: % of 3 rows have the expected id, slug and publication status', n; END IF;
  SELECT count(*) INTO n FROM public.comparison_pages c
   WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     AND (c.entity_a_id IS NOT NULL OR c.entity_b_id IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'SEO-09C A3 failed: % rows already carry entity references; run GATE A before GATE B', n; END IF;
  SELECT count(*) INTO n FROM public.comparison_pages c
   WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     AND (c.embedding IS NOT NULL OR c.embedded_at IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'SEO-09C A4 failed: % rows carry an embedding; manual review required', n; END IF;

  -- A5: the embedded values are exactly three rows for the three targets.
  SELECT count(*) INTO n
    FROM jsonb_to_recordset(vals) AS v(id uuid, content text)
    JOIN jsonb_to_recordset(tgt) AS t(id uuid) ON v.id = t.id
   WHERE v.content IS NOT NULL;
  IF n <> 3 OR jsonb_array_length(vals) <> 3 THEN RAISE EXCEPTION 'SEO-09C A5 failed: embedded values incomplete'; END IF;

  -- A6: all three rows hold the production baseline, or all three the approved content.
  SELECT count(*) FILTER (WHERE encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.pre),
         count(*) FILTER (WHERE encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h)
    INTO n_initial, n_final
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, pre text, h text) ON c.id = t.id;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_before
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));

  IF n_final = 3 THEN
    RAISE NOTICE 'SEO-09C GATE A forward: approved content already present, nothing to change';
  ELSIF n_initial = 3 THEN
    UPDATE public.comparison_pages c
       SET title = v.title, content = v.content, summary = v.summary,
           meta_title = v.meta_title, meta_description = v.meta_description,
           faq_json = v.faq_json, pros_cons_json = v.pros_cons_json, schema_json = v.schema_json
      FROM jsonb_to_recordset(vals) AS v(id uuid, title text, content text, summary text, meta_title text,
                                         meta_description text, faq_json jsonb, pros_cons_json jsonb, schema_json jsonb)
      JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, pre text, h text) ON t.id = v.id
     WHERE c.id = v.id AND c.slug = t.slug AND c.published
       AND c.entity_a_id IS NULL AND c.entity_b_id IS NULL
       AND c.embedding IS NULL AND c.embedded_at IS NULL
       AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.pre;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 3 THEN RAISE EXCEPTION 'SEO-09C GATE A forward update failed: changed % rows, expected 3', changed; END IF;
  ELSE
    RAISE EXCEPTION 'SEO-09C A6 failed: mixed or unknown state (% original, % updated of 3 rows)', n_initial, n_final;
  END IF;

  -- Postconditions, verified before the statement completes.
  SELECT count(*) INTO n
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, pre text, h text) ON c.id = t.id
   WHERE c.slug = t.slug AND c.published
     AND c.entity_a_id IS NULL AND c.entity_b_id IS NULL
     AND c.embedding IS NULL AND c.embedded_at IS NULL
     AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C GATE A forward postcondition failed: % of 3 rows in the exact end state', n; END IF;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_after
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));
  IF others_after IS DISTINCT FROM others_before THEN
    RAISE EXCEPTION 'SEO-09C GATE A forward postcondition failed: other comparison rows changed';
  END IF;

  -- Exact state of the three rows after this run, including updated_at.
  FOR r IN
    SELECT c.slug, encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') AS post, c.updated_at
      FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.slug
  LOOP
    RAISE NOTICE 'SEO09C_A_POSTOP % % %', r.slug, r.post, to_char(r.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  END LOOP;

  RAISE NOTICE 'SEO-09C GATE A forward: % rows changed', changed;
END
$seo09c$;

-- The same state as a result set. This SELECT is read-only and can be re-run on its own
-- at any time; it is the supported way to obtain the row tokens where NOTICE is not shown.
SELECT 'SEO09C_A_POSTOP ' || c.slug || ' ' || encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') || ' ' || to_char(c.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  FROM public.comparison_pages c
 WHERE c.id IN ('a065b96d-a1d9-4dc9-b4de-595232e5ce71', 'c74c4327-647d-4f68-8d3f-f0f4d1d1654d', '0e8ac83f-32e1-4982-b401-dfca98b71702')
 ORDER BY c.slug;

COMMIT;

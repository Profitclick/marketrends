-- SEO-09C GATE A – rollback content update for three comparison_pages rows (SEO-09C.2)
--
-- OPERATIONAL ARTIFACT. NOT A MIGRATION. Never place this file in a migrations folder.
-- Generated from docs/ops/seo-09c/editorial/*.json (approved proposals) and
-- docs/ops/seo-09c/editorial/production-baseline.json (production values read 8 Dec 2026).
-- Run only after separate, explicit production approval. If GATE B was applied, run gate-b-rollback.sql FIRST.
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
-- Conditional: restores the production baseline only while the three rows are byte-for-byte in
-- the post-operative state reported by gate-a-forward.sql. Replace the three
-- POSTOP_TOKEN_REQUIRED_<slug> placeholders with those row tokens. Any later change aborts.
-- The original updated_at values cannot be restored (the trigger sets now()).
--
-- OUTPUT: three lines "SEO09C_A_ROLLEDBACK <slug> <row token> <updated_at UTC>".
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
    {"id":"a065b96d-a1d9-4dc9-b4de-595232e5ce71","slug":"chatgpt-vs-claude","pre":"d662111ddee547e5f9ff40acd541b217db2346fb659bee694bd1c738da083a16","h":"978a490dcc2d2df4ef3dcd20a885d451c9e26b907524d2a253d6ad2282b69e8f","post":"POSTOP_TOKEN_REQUIRED_chatgpt-vs-claude"},
    {"id":"c74c4327-647d-4f68-8d3f-f0f4d1d1654d","slug":"nvidia-vs-amd","pre":"f1edfedb5bcfdac9e97ad4396f565aeddc67959ef99748c9fb453691f80afda9","h":"486b47e8083a0cdcb38d061a8ac34a8a23cff74cb471687b2732bc2d26577976","post":"POSTOP_TOKEN_REQUIRED_nvidia-vs-amd"},
    {"id":"0e8ac83f-32e1-4982-b401-dfca98b71702","slug":"openai-vs-anthropic","pre":"c256a1c0562324571df267696cf4f9b453d60b2a7e9e8406fcd7ab7e7d681e05","h":"37710c6137e364fe0f6f2551d83ec875de36482acf81392142c285264ebbe82c","post":"POSTOP_TOKEN_REQUIRED_openai-vs-anthropic"}
  ]';
  vals CONSTANT jsonb := $seo09c_data$[
{
"id": "a065b96d-a1d9-4dc9-b4de-595232e5ce71",
"title": "ChatGPT vs Claude: En faglig sammenligning",
"content": "## Oversikt\n\nI det nåværende landskapet for kunstig intelligens (KI) står kampen i stor grad mellom OpenAIs ChatGPT (drevet av GPT-4o-arkitekturen) og Anthropics Claude (med modellfamilien Sonnet, Opus og Haiku). For finansielle og tekniske beslutningstakere handler valget ikke lenger om hvilken modell som er «smartest», men om hvilken arkitektur som best løser spesifikke oppgaver knyttet til nøyaktighet, sikkerhet og kontekstforståelse.\n\nChatGPT har siden lanseringen i 2022 dominert markedet gjennom et bredt økosystem og integrasjoner. OpenAI har posisjonert verktøyet som en alt-i-ett-plattform med bildegenerering (DALL-E), avansert dataanalyse og web-søk. Claude, utviklet av avhoppere fra OpenAI, har valgt en annen filosofi. Deres fokus ligger på «Constitutional AI» – et rammeverk designet for å gjøre modellen mer forutsigbar, mindre tilbøyelig til hallusinering og mer menneskeorientert i tonen.\n\n## Sentrale forskjeller\n\nDe tekniske forskjellene mellom modellene er mest merkbare på tre områder: kontekstvindu, resonnement og multimodalitet.\n\n**Kontekstvindu og minne:** Claude har lenge ledet an med et meget stort kontekstvindu (opptil 200 000 tokens i standardversjonen). Dette tillater analyse av hele årsrapporter, omfattende kodebaser eller flere tunge PDF-dokumenter i én operasjon uten at modellen mister tråden. ChatGPT har gradvis økt sin kapasitet, men oppleves ofte mer fragmentert når informasjonsmengden blir ekstremt stor.\n\n**Resonneringsstil:** Claude (spesielt 3.5 Sonnet) er kjent for en mer nyansert og mindre «robotisk» skrivemåte. Den er ofte bedre til å følge komplekse instruksjoner uten å ty til standardiserte fraser. ChatGPT er på sin side mer aggressiv i sin problemløsning og har en tendens til å være mer konsis, noe som er fordelaktig for raske avklaringer og koding.\n\n**Verktøy og integrasjon:** ChatGPT har et betydelig forsprang på økosystem. Gjennom GPT Store og omfattende API-støtte kan ChatGPT kobles direkte til bedriftens interne databaser mer sømløst enn Claude. OpenAI tilbyr også bedre støtte for stemmeinteraksjon og sanntids bildeanalyse.\n\n## Bruksområder\n\nValg av verktøy bør styres av den spesifikke arbeidsoppgaven:\n\n1. **Dataanalyse og koding:** Her er ChatGPTs «Advanced Data Analysis»-modul svært potent. Den kan skrive og kjøre Python-kode internt for å generere grafer og regresjonsanalyser. Claude 3.5 Sonnet har imidlertid vist seg å være ekstremt presis på koding, spesielt når det gjelder feilsøking og arkitekturforståelse, og deres «Artifacts»-funksjon gir en overlegen visuell forhåndsvisning av kode og nettsider.\n\n2. **Dokumentgransking:** For juridiske avdelinger eller finansanalytikere som skal prosessere prospekter, er Claude ofte foretrukket. Evnen til å oppsummere store mengder tekst uten å utelate kritiske detaljer er per i dag mer stabil hos Anthropic.\n\n3. **Kreativ skriving og kommunikasjon:** Claude produserer tekst som i større grad ligner menneskelig sakprosa. ChatGPT krever ofte mer omfattende «prompting» for å unngå klisjeer og en forutsigbar struktur.\n\n## Norsk kontekst\n\nFor norske virksomheter er språkstøtte og personvern (GDPR) de viktigste faktorene. Begge modellene støtter norsk flytende, men de er trent på ulike datasett. ChatGPT har generelt hatt en bredere eksponering mot norske nettsider og medier, noe som av og til gir den en marginal fordel på kulturelle referanser og spesifikke norske lover.\n\nNår det gjelder personvern, tilbyr begge leverandørene bedriftsløsninger (Enterprise-versjoner) som garanterer at data ikke brukes til trening av modellene. Dette er et absolutt krav for finanssektoren. Det er verdt å merke seg at Anthropic har profilert seg tungt på sikkerhet og etikk, noe som kan gjøre det enklere å få godkjent verktøyet i konservative IT-avdelinger. Samtidig er Microsoft Azure sin integrasjon av OpenAI-modeller ofte den raskeste veien til profesjonell bruk for norske selskaper som allerede er i Microsofts økosystem.\n\n## Konklusjon\n\nDet finnes ingen entydig vinner. ChatGPT er det mest allsidige verktøyet med best multimodal støtte og integrasjonsmuligheter. Claude er det foretrukne valget for dybdeanalyse av tekst, koding og oppgaver som krever en mer sofistikert språklig tone. For profesjonelle brukere vil det i mange tilfeller være mest hensiktsmessig å ha tilgang til begge, da de utfyller hverandres svakheter.",
"summary": "En analyse av de to ledende språkmodellene fra OpenAI og Anthropic, vurdert ut fra teknisk arkitektur, sikkerhetsfilosofi og praktisk anvendelse i profesjonell kontekst. Artikkelen belyser hvordan modellene presterer for norske brukere og deres respektive styrker innen dataanalyse og tekstproduksjon.",
"meta_title": "ChatGPT vs Claude: Profesjonell sammenligning for 2024",
"meta_description": "Dypdykk i forskjellene mellom ChatGPT og Claude for finans og tech. Les om sikkerhet, kontekstvindu og norsk språkstøtte.",
"faq_json": [
{
"a": "Begge er svært gode. ChatGPT har ofte en fordel på lokale referanser, mens Claude skriver mer flytende norsk sakprosa.",
"q": "Hvilken modell er best på norsk?"
},
{
"a": "Kun ved bruk av Enterprise- eller API-løsninger. Standardversjoner kan bruke data til trening med mindre du aktivt velger det bort.",
"q": "Er dataene mine trygge i disse modellene?"
},
{
"a": "Det er for tiden dødt løp. Claude 3.5 Sonnet regnes ofte som mer presis på logikk, mens ChatGPT er bedre på raskt å skrive kortere skript.",
"q": "Hvem er best til koding?"
},
{
"a": "Ja, begge kan analysere opplastede filer, men Claude håndterer betydelig større dokumentmengder samtidig.",
"q": "Kan de lese PDF-filer?"
}
],
"pros_cons_json": {
"a_cons": [
"Kan virke mer mekanisk i språket",
"Oftere problemer med å følge svært lange instruksjoner konsekvent",
"Høyere tendens til overdreven selvsikkerhet ved feil"
],
"a_pros": [
"Markedsledende multimodalitet (lyd, bilde, tekst)",
"Eksepsjonell på dataanalyse med interne Python-verktøy",
"Stort økosystem med GPT-er og tredjeparts-plugins"
],
"b_cons": [
"Mangler innebygd bildegenerering",
"Færre integrasjonsmuligheter for privatpersoner enn OpenAI",
"Noe mer restriktiv i hva den nekter å svare på grunnet sikkerhetsfilter"
],
"b_pros": [
"Overlegen behandling av store dokumenter (kontekstvindu)",
"Mer naturlig og nyansert skriftlig formuleringsevne",
"Fokus på sikkerhet og redusert hallusinering via Constitutional AI"
]
},
"schema_json": {
"@type": "FAQPage",
"@context": "https://schema.org",
"mainEntity": [
{
"name": "Hvilken modell er best på norsk?",
"@type": "Question",
"acceptedAnswer": {
"text": "Begge er svært gode. ChatGPT har ofte en fordel på lokale referanser, mens Claude skriver mer flytende norsk sakprosa.",
"@type": "Answer"
}
},
{
"name": "Er dataene mine trygge i disse modellene?",
"@type": "Question",
"acceptedAnswer": {
"text": "Kun ved bruk av Enterprise- eller API-løsninger. Standardversjoner kan bruke data til trening med mindre du aktivt velger det bort.",
"@type": "Answer"
}
},
{
"name": "Hvem er best til koding?",
"@type": "Question",
"acceptedAnswer": {
"text": "Det er for tiden dødt løp. Claude 3.5 Sonnet regnes ofte som mer presis på logikk, mens ChatGPT er bedre på raskt å skrive kortere skript.",
"@type": "Answer"
}
},
{
"name": "Kan de lese PDF-filer?",
"@type": "Question",
"acceptedAnswer": {
"text": "Ja, begge kan analysere opplastede filer, men Claude håndterer betydelig større dokumentmengder samtidig.",
"@type": "Answer"
}
}
]
}
},
{
"id": "c74c4327-647d-4f68-8d3f-f0f4d1d1654d",
"title": "Nvidia vs AMD: En faglig sammenligning",
"content": "## Oversikt\nKampen mellom Nvidia (NVDA) og Advanced Micro Devices (AMD) har flyttet seg fra nisjen for spillentusiaster til å bli selve fundamentet i den globale teknologiske infrastrukturen. Mens de historisk sett konkurrerte om markedsandeler innen grafikkort (GPU), har dagens landskap blitt redefinert av behovet for massiv regnekraft til kunstig intelligens (AI) og høyytelsesberegninger (HPC).\n\nNvidia har transformert seg fra en maskinvareprodusent til et fullstendig økosystemselskap. Med sin proprietære CUDA-arkitektur har de skapt en «moat» – en konkurransefordel – som er vanskelig å bryte. AMD har på sin side posisjonert seg som den fremste utfordreren ved å satse på åpne standarder og en fleksibel «chiplet»-arkitektur, som har gjort dem svært konkurransedyktige både i CPU- og GPU-markedet.\n\n## Sentrale forskjeller\nDe tekniske strategiene skiller seg fundamentalt på flere områder:\n\n**Programvare og økosystem:** Nvidia har investert milliarder i CUDA (Compute Unified Device Architecture) over to tiår. Dette gjør at utviklere av AI-modeller er låst til Nvidias maskinvare fordi verktøyene og bibliotekene er optimalisert for deres kjerner. AMD svarer med ROCm (Radeon Open Compute), en åpen kildekode-plattform som tar sikte på å gjøre overgangen fra Nvidia til AMD så sømløs som mulig, men de ligger fortsatt bak når det gjelder modenhet og utbredelse.\n\n**Maskinvarearkitektur:** Nvidia benytter en monolitisk tilnærming for sine high-end brikker (som H100), noe som gir ekstrem ytelse, men høye produksjonskostnader. AMD benytter en chiplet-design i sin MI300-serie, hvor flere mindre brikker kobles sammen. Dette gir bedre utbytte i produksjonen og potensielt lavere priser, samtidig som det gir stor fleksibilitet i konfigurasjonen.\n\n**Markedsposisjonering:** Nvidia innehar en tilnærmet monopolposisjon i markedet for AI-trening, med anslagsvis 80-90 % markedsandel. AMD er i ferd med å etablere seg som et reelt alternativ for AI-inferens (kjøring av modeller) og er allerede en dominerende aktør i spillkonsoller og server-CPUer via sin EPYC-serie.\n\n## Bruksområder\nValget mellom de to avhenger av spesifikke forretningsbehov:\n\n1.  **AI-trening og Deep Learning:** Her er Nvidia den ubestridte lederen. For selskaper som trener store språkmodeller (LLMs), er Nvidia H100 og den kommende Blackwell-arkitekturen industristandarden på grunn av rå ytelse og programvarestøtte.\n2.  **Datasenter og Cloud:** AMD har vunnet store markedsandeler i skyen (Azure, AWS, Google Cloud) med sine EPYC-prosessorer, som ofte tilbyr bedre ytelse per krone og per watt enn konkurrenten Intel, og nå utfordrer de Nvidia direkte med Instinct-serien.\n3.  **Grafisk design og Gaming:** Nvidia leder på strålesporing (Ray Tracing) og AI-oppskalering (DLSS). AMD er ofte foretrukket for de som ønsker mest mulig rå ytelse og videominne (VRAM) for pengene, spesielt i mellomklassen.\n\n## Norsk kontekst\nFor norske selskaper og investorer er denne duopol-situasjonen relevant på flere felt. Statens pensjonsfond utland (Oljefondet) har betydelige eierandeler i begge selskapene, noe som gjør deres suksess direkte relevant for norsk nasjonalformue. \n\nInnenfor akademia og forskning, som ved NTNU og tungregningsressursene i Sigma2, er valget av arkitektur kritisk for langsiktig kompetansebygging. Norske teknologibedrifter må i økende grad vurdere om de skal investere i det dyre, men standardiserte Nvidia-økosystemet, eller satse på AMDs mer åpne løsninger for å unngå «vendor lock-in». Med økende fokus på grønn energi og energieffektivitet i norske datasentre, blir også AMDs fokus på ytelse per watt et viktig konkurransefortrinn i det nordiske markedet.",
"summary": "En dypgående teknisk og økonomisk analyse av de to dominerende aktørene i halvlederindustrien. Denne sammenligningen utforsker deres posisjonering innen kunstig intelligens, datasentre og grafikkprosessering for beslutningstakere.",
"meta_title": "Nvidia vs AMD: Teknisk og økonomisk sammenligning (2024)",
"meta_description": "En faglig analyse av Nvidia og AMD. Vi ser på AI-dominans, GPU-arkitektur, CUDA vs ROCm og strategisk posisjonering i teknologimarkedet.",
"faq_json": [
{
"a": "Nvidia dominerer markedet for AI-trening, som har ekstremt høye marginer og vekst. Deres programvareplattform CUDA skaper også store barrierer for konkurrenter.",
"q": "Hvorfor er Nvidia så mye mer verdt enn AMD?"
},
{
"a": "Ikke direkte. Programvare skrevet for CUDA må porteres til AMDs ROCm-plattform. Verktøy som 'HIPIFY' hjelper til med dette, men det krever teknisk innsats.",
"q": "Kan AMD kjøre Nvidia-programvare?"
},
{
"a": "Nvidia er best for de som vil ha toppytelse og Ray Tracing (RTX 4090). AMD er ofte det beste valget for verdiorienterte gamere (Radeon RX 7800 XT).",
"q": "Hvem er best for gaming i 2024?"
},
{
"a": "Chiplets lar AMD kombinere flere små brikker i én pakke. Dette senker produksjonsfeil og kostnader, som gjør at de kan tilby flere kjerner til en lavere pris enn Nvidias monolitiske brikker.",
"q": "Hva betyr 'chiplets' for AMDs konkurransekraft?"
}
],
"pros_cons_json": {
"a_cons": [
"Høy inngangspris (Premium pricing)",
"Proprietær programvarelåsing",
"Begrenset mengde VRAM i konsumentsegmentet"
],
"a_pros": [
"Markedsledende AI-økosystem (CUDA)",
"Overlegen strålesporing (Ray Tracing)",
"Aggressiv veikart for ny teknologi",
"Høy annenhåndsverdi på maskinvare"
],
"b_cons": [
"Svakere programvarestøtte for AI-utvikling",
"Ligger bak på AI-drevet bildebehandling",
"Mindre markedsandel i bedriftsmarkedet for GPU"
],
"b_pros": [
"Bedre pris/ytelse-forhold i mange segmenter",
"Åpne kildekodestandarder (ROCm, FSR)",
"Ledende chiplet-teknologi",
"Større mengde videominne (VRAM) per krone"
]
},
"schema_json": {
"@type": "FAQPage",
"@context": "https://schema.org",
"mainEntity": [
{
"name": "Hvorfor er Nvidia så mye mer verdt enn AMD?",
"@type": "Question",
"acceptedAnswer": {
"text": "Nvidia dominerer markedet for AI-trening, som har ekstremt høye marginer og vekst. Deres programvareplattform CUDA skaper også store barrierer for konkurrenter.",
"@type": "Answer"
}
},
{
"name": "Kan AMD kjøre Nvidia-programvare?",
"@type": "Question",
"acceptedAnswer": {
"text": "Ikke direkte. Programvare skrevet for CUDA må porteres til AMDs ROCm-plattform. Verktøy som 'HIPIFY' hjelper til med dette, men det krever teknisk innsats.",
"@type": "Answer"
}
},
{
"name": "Hvem er best for gaming i 2024?",
"@type": "Question",
"acceptedAnswer": {
"text": "Nvidia er best for de som vil ha toppytelse og Ray Tracing (RTX 4090). AMD er ofte det beste valget for verdiorienterte gamere (Radeon RX 7800 XT).",
"@type": "Answer"
}
},
{
"name": "Hva betyr 'chiplets' for AMDs konkurransekraft?",
"@type": "Question",
"acceptedAnswer": {
"text": "Chiplets lar AMD kombinere flere små brikker i én pakke. Dette senker produksjonsfeil og kostnader, som gjør at de kan tilby flere kjerner til en lavere pris enn Nvidias monolitiske brikker.",
"@type": "Answer"
}
}
]
}
},
{
"id": "0e8ac83f-32e1-4982-b401-dfca98b71702",
"title": "OpenAI vs Anthropic: En faglig sammenligning",
"content": "## Oversikt\n\nI det nåværende landskapet for kunstig intelligens (KI) er OpenAI og Anthropic de to mest toneangivende aktørene i utviklingen av store språkmodeller (LLMs). OpenAI, støttet av Microsoft, har gjennom ChatGPT og GPT-serien definert massemarkedet for generativ KI. Anthropic, grunnlagt av tidligere OpenAI-ledere og støttet av Amazon og Google, har posisjonert seg som et sikkerhetsfokusert alternativ med sin Claude-serie.\n\nBegge selskapene opererer i skjæringspunktet mellom avansert forskning og kommersiell programvareutvikling. Valget mellom disse plattformene handler i økende grad om balansen mellom rå kraft, integrasjonsmuligheter og metodikk for modelljustering.\n\n## Sentrale forskjeller\n\n### Arkitektur og filosofi\nOpenAI har historisk fulgt en strategi preget av maksimalistisk skalering. Deres tilnærming bygger på ideen om at større datasett og mer beregningskraft direkte korrelerer med høyere intelligens. Dette har resultert i modeller som GPT-4o, som utmerker seg i multimodalitet og kompleks problemløsning.\n\nAnthropic skiller seg ut gjennom sin proprietære metodikk kalt «Constitutional AI». I stedet for utelukkende å stole på menneskelig tilbakemelding (RLHF), er Claude-modellene trent til å følge en spesifikk «grunnlov» eller et sett med prinsipper. Formålet er å redusere risikoen for hallusinering og sikre at modellen er mer selvkritisk og saklig.\n\n### Modellkapasitet og kontekstvindu\nEt kritisk teknisk skillepunkt har vært håndtering av store datamengder. Anthropic var tidlig ute med omfattende kontekstvinduer (opptil 200 000 tokens), noe som gjør Claude 3.5 Sonnet spesielt egnet for analyse av lange dokumenter, teknisk dokumentasjon og omfattende kodearkiver. OpenAI har gradvis økt sine rammer, men fokuserer mer på effektivitet og hastighet gjennom arkitekturoppdateringer.\n\n## Bruksområder\n\n### Finansiell analyse og rapportering\nFor finansanalytikere er nøyaktighet og kildehenvisning avgjørende. Anthropic foretrekkes ofte i situasjoner der man skal oppsummere komplekse årsapporter eller juridiske kontrakter, da Claude har en tendens til å være mer tilbakeholden med å dikte opp fakta (lavere hallusineringsrate). OpenAI er på sin side overlegen når det gjelder dataanalyse via verktøy som «Advanced Data Analysis», som kan utføre Python-skript i sanntid for å visualisere trender.\n\n### Programvareutvikling\nInnen koding (Software Engineering) konkurrerer modellene tett. Mens GPT-4o er kjent for sin brede kunnskap om mange rammeverk, rapporterer mange utviklere at Claude 3.5 Sonnet leverer mer elegant og feilfri kode, spesielt i komplekse arkitektoniske diskusjoner. Integrasjonen av verktøy som «Artifacts» hos Anthropic forbedrer arbeidsflyten for frontend-utvikling og prototyping.\n\n## Norsk kontekst\n\nI Norge påvirkes valget i stor grad av regulatoriske rammebetingelser som GDPR og Schrems II. OpenAI er tilgjengelig gjennom Microsoft Azure OpenAI Service, noe som gir norske bedrifter muligheten til å kjøre modellene innenfor eksisterende europeiske datasentre og sikkerhetsavtaler. Dette er ofte en avgjørende faktor for offentlig sektor og finansinstitusjoner.\n\nAnthropic er tilgjengelig via Amazon Bedrock og Google Cloud Vertex AI. Selv om disse plattformene også tilbyr datasentre i Europa, har OpenAI per nå et forsprang i det norske bedriftsmarkedet på grunn av Microsofts dype penetrasjon i IT-infrastrukturen. Språkteknisk håndterer begge modellene bokmål og nynorsk på et profesjonelt nivå, men OpenAI har tradisjonelt hatt en marginal fordel i kulturell forståelse av norske kontekster grunnet større treningsmengder på norsk tekst.\n\n## Konklusjon\n\nOpenAI forblir markedslederen for de som søker det mest allsidige økosystemet og de sterkeste multimodale funksjonene. Anthropic representerer det foretrukne valget for virksomheter som prioriterer sikkerhet, transparens og analyse av omfattende tekstmengder uten støy. For norske beslutningstakere vil valget ofte bero på eksisterende skyinfrastruktur snarere enn ren modellkraft.",
"summary": "En analyse av de to ledende aktørene innen generativ kunstig intelligens, med fokus på arkitektur, sikkerhetsfilosofi og kommersiell anvendelse. Artikkelen belyser hvordan OpenAI og Anthropic posisjonerer seg ulikt for finansielle og tekniske sektorer.",
"meta_title": "OpenAI vs Anthropic: Sammenligning for fagfolk",
"meta_description": "En teknisk sammenligning av OpenAI og Anthropic. Vi ser på forskjeller i arkitektur, sikkerhet og bruk i finans og tech.",
"faq_json": [
{
"a": "Per i dag regnes Claude 3.5 Sonnet som en av de sterkeste modellene for programmering, ofte med mer presis logikk enn GPT-4o.",
"q": "Er Claude bedre enn ChatGPT til koding?"
},
{
"a": "Begge kan brukes sikkert via bedriftsløsninger (Azure eller AWS/GCP), men Anthropic har sikkerhet som sin kjernefilosofi via Constitutional AI.",
"q": "Hvilken modell er tryggest for behandling av sensitive data?"
},
{
"a": "Ja, Claude-modellene har svært god forståelse av norsk og produserer tekst med høy grammatisk korrekthet.",
"q": "Støtter Anthropic norsk språk?"
},
{
"a": "Prisingen er konkurransedyktig hos begge, men varierer basert på modellstørrelse og bruk av kontekstvindu. OpenAI er ofte rimeligere for små forespørsler.",
"q": "Hvem er billigst i bruk for utviklere?"
}
],
"pros_cons_json": {
"a_cons": [
"Noe høyere tendens til hallusinering enn konkurrenten",
"Kan oppleves som mer restriktiv i samtaler (RLHF-filter)",
"Varierende ytelse over tid (modell-drift)"
],
"a_pros": [
"Ledende på multimodalitet (lyd, bilde, video)",
"Omfattende økosystem og API-integrasjoner",
"Tilgjengelig via Microsoft Azure for enterprise-sikkerhet"
],
"b_cons": [
"Mangler foreløpig innebygd bildegenerering i samme grad",
"Færre tredjeparts-integrasjoner enn OpenAI",
"Noe senere utrulling av avanserte stemmefunksjoner"
],
"b_pros": [
"Høyere grad av saklighet og lavere hallusineringsrate",
"Markedsledende kontekstvindu for store dokumenter",
"Overlegen på nyansert koding og logisk resonnering"
]
},
"schema_json": {
"@type": "FAQPage",
"@context": "https://schema.org",
"mainEntity": [
{
"name": "Er Claude bedre enn ChatGPT til koding?",
"@type": "Question",
"acceptedAnswer": {
"text": "Per i dag regnes Claude 3.5 Sonnet som en av de sterkeste modellene for programmering, ofte med mer presis logikk enn GPT-4o.",
"@type": "Answer"
}
},
{
"name": "Hvilken modell er tryggest for behandling av sensitive data?",
"@type": "Question",
"acceptedAnswer": {
"text": "Begge kan brukes sikkert via bedriftsløsninger (Azure eller AWS/GCP), men Anthropic har sikkerhet som sin kjernefilosofi via Constitutional AI.",
"@type": "Answer"
}
},
{
"name": "Støtter Anthropic norsk språk?",
"@type": "Question",
"acceptedAnswer": {
"text": "Ja, Claude-modellene har svært god forståelse av norsk og produserer tekst med høy grammatisk korrekthet.",
"@type": "Answer"
}
},
{
"name": "Hvem er billigst i bruk for utviklere?",
"@type": "Question",
"acceptedAnswer": {
"text": "Prisingen er konkurransedyktig hos begge, men varierer basert på modellstørrelse og bruk av kontekstvindu. OpenAI er ofte rimeligere for små forespørsler.",
"@type": "Answer"
}
}
]
}
}
]$seo09c_data$;
  n int;
  n_initial int;
  n_final int;
  n_tokens int;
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
  IF n <> 0 THEN RAISE EXCEPTION 'SEO-09C A3 failed: % rows already carry entity references; run gate-b-rollback.sql first', n; END IF;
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

  -- A6: all three rows already restored, or all three in the verified post-operative state.
  SELECT count(*) FILTER (WHERE encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.pre),
         count(*) FILTER (WHERE encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h
                            AND encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') = t.post),
         count(*) FILTER (WHERE t.post ~ '^[0-9a-f]{64}$')
    INTO n_initial, n_final, n_tokens
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, pre text, h text, post text) ON c.id = t.id;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_before
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));

  IF n_initial = 3 THEN
    RAISE NOTICE 'SEO-09C GATE A rollback: production baseline already present, nothing to change';
  ELSIF n_tokens <> 3 THEN
    RAISE EXCEPTION 'SEO-09C GATE A rollback: post-operative baseline missing; fill in the three row tokens from gate-a-forward.sql';
  ELSIF n_final = 3 THEN
    UPDATE public.comparison_pages c
       SET title = v.title, content = v.content, summary = v.summary,
           meta_title = v.meta_title, meta_description = v.meta_description,
           faq_json = v.faq_json, pros_cons_json = v.pros_cons_json, schema_json = v.schema_json
      FROM jsonb_to_recordset(vals) AS v(id uuid, title text, content text, summary text, meta_title text,
                                         meta_description text, faq_json jsonb, pros_cons_json jsonb, schema_json jsonb)
      JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, pre text, h text, post text) ON t.id = v.id
     WHERE c.id = v.id AND c.slug = t.slug AND c.published
       AND c.entity_a_id IS NULL AND c.entity_b_id IS NULL
       AND c.embedding IS NULL AND c.embedded_at IS NULL
       AND encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') = t.post
       AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 3 THEN RAISE EXCEPTION 'SEO-09C GATE A rollback update failed: changed % rows, expected 3', changed; END IF;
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
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.pre;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C GATE A rollback postcondition failed: % of 3 rows in the exact end state', n; END IF;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_after
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));
  IF others_after IS DISTINCT FROM others_before THEN
    RAISE EXCEPTION 'SEO-09C GATE A rollback postcondition failed: other comparison rows changed';
  END IF;

  -- Exact state of the three rows after this run, including updated_at.
  FOR r IN
    SELECT c.slug, encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') AS post, c.updated_at
      FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.slug
  LOOP
    RAISE NOTICE 'SEO09C_A_ROLLEDBACK % % %', r.slug, r.post, to_char(r.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  END LOOP;

  RAISE NOTICE 'SEO-09C GATE A rollback: % rows changed', changed;
END
$seo09c$;

-- The same state as a result set. This SELECT is read-only and can be re-run on its own
-- at any time; it is the supported way to obtain the row tokens where NOTICE is not shown.
SELECT 'SEO09C_A_ROLLEDBACK ' || c.slug || ' ' || encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') || ' ' || to_char(c.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  FROM public.comparison_pages c
 WHERE c.id IN ('a065b96d-a1d9-4dc9-b4de-595232e5ce71', 'c74c4327-647d-4f68-8d3f-f0f4d1d1654d', '0e8ac83f-32e1-4982-b401-dfca98b71702')
 ORDER BY c.slug;

COMMIT;

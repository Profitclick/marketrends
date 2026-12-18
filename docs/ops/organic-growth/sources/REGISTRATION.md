# Kilderegistreringspakke

Målt 2026-12-09T22:31:00.241Z med `bun scripts/source-verify.ts` (lesekun, ingen database- eller AI-kall). Rådata: `verification.json`. Adresser: `probes.json`.

Tallene under er **målt** i denne kjøringen. Autoritet er redaksjonell vurdering, ikke en måling. Popularitet, søkevolum og etterspørsel er **ukjent** for alle feeder: ingen av dem leverer slike tall.

## Feeder

| Kilde | Type | Fagområde | Eksakt adresse | Svar | Lest/rå | Gyldig dato | Nyeste sak (t) | Median mellom saker (t) | Rettigheter | Kostnad | Bruk | Beslutning |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Norges Bank – pressemeldinger | Primær | Pengepolitikk, finansiell stabilitet | `https://www.norges-bank.no/RSS/Pressemeldinger---Norges-Bank/` | 200 | 5/5 | 5 | 229.5 | 457.5 | Gjenbruk med kilde (bekreftet på norges-bank.no/Opphavsrett) | Gratis | Nyheter, evergreen, Academy | REGISTRER – godkjent for autopublisering |
| Norges Bank – foredrag og taler | Primær | Pengepolitikk | `https://www.norges-bank.no/RSS/Foredrag-og-taler---Norges-Bank/` | 200 | 5/5 | 5 | 828.5 | 336.5 | Som over | Gratis | Nyheter, evergreen | REGISTRER – godkjent for autopublisering |
| Norges Bank – rundskriv | Primær | Regelverk | `https://www.norges-bank.no/RSS/Rundskriv---Norges-Bank/` | 200 | 5/5 | 5 | 971.5 | 2928 | Som over | Gratis | – | IKKE REGISTRER – median 122 døgn mellom saker, uten beskrivelse |
| Statistisk sentralbyrå – nyheter | Primær | Norsk økonomi, statistikk | `https://www.ssb.no/rss` | 200 | 28/28 | 28 | 15.5 | 0 | CC BY 4.0 (bekreftet på ssb.no/diverse/lisens) | Gratis | Nyheter, evergreen, markedsdata, Academy | REGISTRER – godkjent for autopublisering |
| Finanstilsynet – nyheter | Primær | Regulering, tilsyn | `https://www.finanstilsynet.no/rss/nyheter/` | 200 | 20/20 | 20 | 14.4 | 23.6 | UKJENT – vilkårsside ikke funnet | Gratis | Nyheter, sammenligninger | REGISTRER INAKTIV – rettigheter ubekreftet; artikkelsider gir ikke lesbar tekst uten JavaScript |
| Regjeringen.no – alt innhold | Primær | Regulering, statsbudsjett | `https://www.regjeringen.no/no/rss/Rss/2581966/` | 200 | 99/99 | 98 | 5.5 | 0.3 | UKJENT – vilkårsside svarte 403 | Gratis | Nyheter, evergreen | REGISTRER INAKTIV – rettigheter ubekreftet; artikkelsider svarte 403; 27 fremtidsdaterte kalendersaker |
| SEC – pressemeldinger | Primær | Verdipapirregulering, krypto | `https://www.sec.gov/news/pressreleases.rss` | 200 | 25/25 | 25 | 32.4 | 66.5 | Offentlig informasjon, kan kopieres (bekreftet på sec.gov) | Gratis | Nyheter, sammenligninger | REGISTRER – godkjent for autopublisering (krever norsk relevans i saken) |
| ECB – presse, taler, intervjuer | Primær | Pengepolitikk, euroområdet | `https://www.ecb.europa.eu/rss/press.html` | 200 | 15/15 | 15 | 5 | 17.5 | UKJENT – gjenbruksvilkår ikke bekreftet maskinelt | Gratis | Nyheter, evergreen | REGISTRER INAKTIV – rettigheter ubekreftet; uten beskrivelse i feeden |
| Federal Reserve – pressemeldinger | Primær | Pengepolitikk, bankregulering | `https://www.federalreserve.gov/feeds/press_all.xml` | 200 | 20/20 | 20 | 3.5 | 26.8 | Public domain (bekreftet på federalreserve.gov/disclaimer.htm) | Gratis | Nyheter, evergreen | REGISTRER – godkjent for autopublisering (krever norsk relevans i saken) |
| ESMA – nyheter | Primær | EU-verdipapirregulering | `https://www.esma.europa.eu/rss.xml` | 200 | 10/10 | 0 | – | – | Ikke kontrollert | Gratis | – | IKKE REGISTRER – ingen lesbare datoer i feeden |
| BIS – pressemeldinger | Primær | Sentralbanker, stabilitet | `https://www.bis.org/doclist/all_pressrels.rss` | 200 | 5/5 | 5 | 46.5 | 192 | Ikke kontrollert | Gratis | Evergreen | AVVENT – lav frekvens, rettigheter ikke kontrollert |
| EU-kommisjonen – presse | Primær | EU-regulering (EØS) | `https://ec.europa.eu/commission/presscorner/api/rss?language=en` | 200 | 10/10 | 10 | 5.4 | 0.7 | Ikke kontrollert | Gratis | Nyheter, evergreen | AVVENT – rettigheter ikke kontrollert; bredt tema |
| E24 | Sekundær | Norsk næringsliv | `https://e24.no/rss2/` | 200 | 39/39 | 39 | 0.8 | 0.8 | Opphavsrett – kun tittel og lenke | Gratis feed | Oppdagelse | REGISTRER INAKTIV – kun oppdagelse og bekreftelse |
| Dagens Næringsliv | Sekundær | Norsk næringsliv | `https://services.dn.no/api/feed/rss/` | 200 | 29/29 | 29 | 1.1 | 0.5 | Opphavsrett – kun tittel og lenke; betalingsmur | Gratis feed | Oppdagelse | AVVENT – betalingsmur gir ingen kildeevidens |
| Kode24 | Sekundær | Teknologi, AI | `https://www.kode24.no/?lab_viewport=rss` | 200 | 103/103 | 103 | 8.1 | 2.1 | Opphavsrett – kun tittel og lenke | Gratis feed | Oppdagelse | REGISTRER INAKTIV – kun oppdagelse |
| NRK Økonomi | Sekundær | Norsk økonomi | `https://www.nrk.no/okonomi/siste.rss` | 404 | 0/0 | 0 | – | – | – | – | – | IKKE REGISTRER – adressen svarte 404 |
| Shifter (finnes, inaktiv) | Sekundær | Startup | `https://shifter.no/rss` | 404 | 0/0 | 0 | – | – | – | – | – | BEHOLD INAKTIV – adressen svarte 404 |
| Finansavisen | Sekundær | Finans | `https://www.finansavisen.no/rss` | 404 | 0/0 | 0 | – | – | – | – | – | IKKE REGISTRER – adressen svarte 404 |
| Digi.no (aktiv i dag) | Sekundær | Teknologi | `https://www.digi.no/rss` | 200 | 172/172 | 169 | 8.4 | 2.3 | Opphavsrett – kun tittel og lenke | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| Teknisk Ukeblad (aktiv i dag) | Sekundær | Teknologi | `https://www.tu.no/rss` | 200 | 190/191 | 187 | 7.1 | 0.8 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| CNBC (aktiv i dag) | Sekundær | Marked | `https://www.cnbc.com/id/100003114/device/rss/rss.html` | 200 | 30/30 | 30 | 0.1 | 0.2 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| MarketWatch (aktiv i dag) | Sekundær | Marked | `https://feeds.marketwatch.com/marketwatch/topstories` | 200 | 10/10 | 10 | 0.1 | 0.1 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| CoinDesk (aktiv i dag) | Sekundær | Krypto | `https://www.coindesk.com/arc/outboundfeeds/rss/` | 429 | 0/0 | 0 | – | – | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – svarte 429 på denne målingen |
| The Block (aktiv i dag) | Sekundær | Krypto | `https://www.theblock.co/rss.xml` | 200 | 20/20 | 20 | 0.2 | 0.7 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| TechCrunch (aktiv i dag) | Sekundær | Teknologi, startup | `https://techcrunch.com/feed/` | 200 | 20/20 | 20 | 0.1 | 0.4 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| The Verge (aktiv i dag) | Sekundær | Teknologi | `https://www.theverge.com/rss/index.xml` | 200 | 10/10 | 10 | 0.5 | 0.3 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |
| Wired (aktiv i dag) | Sekundær | Teknologi | `https://www.wired.com/feed/rss` | 200 | 50/50 | 50 | 0.5 | 0 | Som over | Gratis feed | Oppdagelse | BEHOLD AKTIV – kun oppdagelse |

## Offisielle API-er, markedsdata og trendsignaler

| Kilde | Eksakt adresse | Svar | Hva tallet er | Vilkår og kostnad | Bruk |
|---|---|---|---|---|---|
| Norges Bank – valutakurser (finnes i data_sources) | `https://data.norges-bank.no/api/data/EXR/B.USD.NOK.SP?format=sdmx-json&lastNObservations=1` | 200 | MÅLT offisiell kurs | Gratis, gjenbruk med kilde | Markedsdata, evergreen |
| Norges Bank – styringsrente | `https://data.norges-bank.no/api/data/IR/B.KPRA.SD.R?format=sdmx-json&lastNObservations=1` | 200 | MÅLT offisiell rente | Gratis, gjenbruk med kilde | Markedsdata, nyheter, Academy |
| SSB – statistikkbank (finnes i data_sources) | `https://data.ssb.no/api/v0/no/table/03013` | 200 | MÅLT offisiell statistikk | Gratis, CC BY 4.0 | Markedsdata, evergreen, Academy |
| ECB – dataportal | `https://data-api.ecb.europa.eu/service/data/EXR/D.NOK.EUR.SP00.A?lastNObservations=1&format=jsondata` | 200 | MÅLT offisiell kurs | Gratis; vilkår ikke bekreftet | Markedsdata |
| CoinGecko – kryptopriser | `https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=nok,usd` | 200 | MÅLT markedspris fra tredjepart | Gratis nivå med kreditering og rategrense; vilkår ikke kontrollert | Markedsdata, sammenligninger |
| Wikimedia – sidevisninger per artikkel | `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/no.wikipedia/all-access/user/Bitcoin/daily/20261201/20261207` | 200 | INDIREKTE indikator: målte sidevisninger på Wikipedia, ikke søkeetterspørsel | Gratis, åpent | Trendsignal for evergreen og Academy |
| Wikimedia – mest viste sider (no) | `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/no.wikipedia/all-access/2026/12/07` | 200 | INDIREKTE indikator | Gratis, åpent | Trendsignal |
| Google Trends – daglige trender (NO) | `https://trends.google.com/trending/rss?geo=NO` | 200 | INDIREKTE indikator: rangert liste med omtrentlige intervaller, ikke søkevolum | Gratis feed; vilkår ikke kontrollert | Trendsignal for nyheter |
| Hacker News – toppsaker | `https://hacker-news.firebaseio.com/v0/topstories.json` | 200 | INDIREKTE indikator: oppmerksomhet i et teknologimiljø, ikke norsk | Gratis | Trendsignal for teknologi |
| GDELT – nyhetsomtale | `https://api.gdeltproject.org/api/v2/doc/doc?query=norges%20bank&mode=artlist&format=json&maxrecords=3` | 429 | INDIREKTE indikator: antall omtaler | Gratis; svarte 429 (maks ett kall per 5 s) | Trendsignal |
| Google Search Console (finnes) | intern synk | – | MÅLT: klikk og visninger for egne sider (egen synlighet, ikke samlet etterspørsel) | Gratis | Eneste målte førstepartssignal; fortsatt kun observasjon |

## Rettigheter – eksakte vilkår for godkjente primærkilder (lest 9. des. 2026)

Vilkårene gjelder utgiverens **egen tekst** på de oppgitte sidetypene. De gjelder ikke hele institusjonens nettsted, og aldri bilder, logoer, vedlegg eller innhold fra tredjepart. Samme opplysninger ligger maskinlesbart i `source-registry.ts` (`licence`, `evidencePaths`); en side utenfor sidetypen gir REVIEW_REQUIRED.

| Kilde | Vilkårsside | Ordlyd (sitat) | Kreditering | Bearbeiding tillatt etter vilkårene | Ikke omfattet | Sidetype vilkårene brukes på |
|---|---|---|---|---|---|---|
| Norges Bank | `https://www.norges-bank.no/Opphavsrett/` | «…forutsatt at ikke annet fremgår på Norges Banks nettsider (på grunn av tredjemanns rettigheter eller andre grunner) er det tillatt å kopiere materiale fra Norges Banks nettsider … dersom Norges Bank oppgis som kilde.» og «Det er ikke tillatt å gjøre endringer i materialets og nettsidenes innhold» | Norges Bank oppgis som kilde | **Nei** – kun uendret kopi | Tredjemanns materiale, sedler (egne regler), bilder, logoer, figurer, nettdesign | `/aktuelt/nyheter/Pressemeldinger/` (vilkårssiden lest på nytt 18.12.2026). Bruk: egen journalistisk omtale av verifiserte fakta med kildeangivelse og lenke – bankens tekst kopieres eller bearbeides ikke |
| Statistisk sentralbyrå | `https://www.ssb.no/diverse/lisens` | «Innhold og layout på disse nettsidene er opphavsrettslig beskyttet. Vi benytter lisensen Creative Commons Navngivelse 4.0 Internasjonal (CC BY 4.0).» | SSB, helst med lenke til ssb.no, lenke til lisensen, merke endringer | Ja | Bilder («kan ikke gjenbrukes av andre enn Statistisk sentralbyrå»), andres materiale | hele ssb.no |
| SEC | `https://www.sec.gov/about/privacy-information` | «Information presented on sec.gov is considered public information and may be copied or further distributed by users of the web site without the SEC's permission. Please consider appropriate citation to the SEC as the source.» | SEC som kilde | Ja | SEC-segl, logoer og illustrasjoner, varemerker, dokumenter skrevet av tredjepart | `/newsroom/press-releases` |
| Federal Reserve Board | `https://www.federalreserve.gov/disclaimer.htm` | «Unless otherwise indicated, information on Board's website is in the public domain and may be copied and distributed without permission. Please cite to the Board as the source of the information.» | Board som kilde | Ja | Foto, grafikk og materiale merket med annen rettighetshaver; segl og logoer | `/newsevents/pressreleases` |
| Finanstilsynet, Regjeringen.no, ECB, Bank of England, selskapenes nyhetsrom | – | Ikke bekreftet (ECBs side ble lest, men gjenbruksavsnittet ble ikke entydig identifisert). | – | – | – | Ikke godkjent for autopublisering |

Hvordan Marketrends bruker kildene, uansett vilkår: egen, selvstendig tekst som gjengir fakta og tall med kildehenvisning og lenke. Ingen avsnitt kopieres. Bilder hentes aldri fra kilden (pilotløpet lagrer nå artikkelen uten bilde, og nettstedets egne reservebilder brukes). Norges Banks vilkår tillater ikke bearbeidede kopier; bruken her er derfor omtale av fakta med kilde, ikke gjengivelse av bankens tekst. Dette er en redaksjonell vurdering, ikke juridisk rådgivning.

## Internasjonale kilder (målt 9. des. 2026 kl. 23:20 UTC)

Internasjonale medier brukes til oppdagelse, bekreftelse og som dekningssignal. Fakta hentes fra primærkilden, og teksten skrives selvstendig på norsk.

| Kilde | Type | Eksakt adresse | Svar | Saker | Rettigheter | Bruk | Beslutning |
|---|---|---|---|---|---|---|---|
| Bank of England | Primær | `https://www.bankofengland.co.uk/rss/news` | 200 | 50 | Ubekreftet | Rentebeslutninger, stabilitet | I kontrakten, ikke autopublisering |
| Nvidia nyhetsrom | Primær (selskap) | `https://nvidianews.nvidia.com/releases.xml` | 200 | 20 | Ubekreftet | Selskapsmeldinger | I kontrakten, ikke autopublisering |
| Microsoft | Primær (selskap) | `https://news.microsoft.com/feed/` | 200 | 10 | Ubekreftet | Selskapsmeldinger | Som over |
| Google | Primær (selskap) | `https://blog.google/rss/` | 200 | 20 | Ubekreftet | Selskapsmeldinger | Som over |
| OpenAI | Primær (selskap) | `https://openai.com/news/rss.xml` | 200 | 200 (lest; feeden er 885 kB med hele arkivet) | Ubekreftet | Selskapsmeldinger | Som over – stor feed, hentes sjeldnere |
| SEC EDGAR 8-K | Primær | `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&output=atom` | 200 | 40 | Offentlig informasjon; innholdet er skrevet av selskapene | Børsmeldinger fra selskaper | AVVENT – høyt volum, krever filter per selskap |
| Bloomberg Markets | Sekundær | `https://feeds.bloomberg.com/markets/news.rss` | 200 | 20 | Kun tittel og lenke; betalingsmur | Oppdagelse, dekning | I kontrakten, kun oppdagelse |
| Financial Times | Sekundær | `https://www.ft.com/rss/home/international` | 200 | 10 | Kun tittel og lenke; betalingsmur | Oppdagelse, dekning | Som over |
| Ars Technica | Sekundær | `https://feeds.arstechnica.com/arstechnica/index` | 200 | 20 | Kun tittel og lenke | Oppdagelse | Som over |
| Sifted | Sekundær | `https://sifted.eu/feed` | 200 | 24 | Kun tittel og lenke | Europeisk startup | Som over |
| Tech.eu | Sekundær | `https://tech.eu/feed/` | 200 | 20 | Kun tittel og lenke | Europeisk startup | Som over |
| Cointelegraph | Sekundær | `https://cointelegraph.com/rss` | 200 | 30 | Kun tittel og lenke | Krypto | Som over |
| Decrypt | Sekundær | `https://decrypt.co/feed` | 200 | 37 | Kun tittel og lenke | Krypto | Som over |
| Techmeme | Aggregator | `https://www.techmeme.com/feed.xml` | 200 | 15 | Kun tittel og lenke | Redaksjonelt rangert toppliste: indirekte dekningssignal | AVVENT – lenkene peker til Techmeme, ikke til kilden |
| VentureBeat | Sekundær | `https://venturebeat.com/feed/` | 429 | – | – | – | IKKE REGISTRER – avviste målingen |
| Finextra | Sekundær | `https://www.finextra.com/rss/headlines.aspx` | 403 | – | – | – | IKKE REGISTRER – blokkerer maskinell lesing |
| IMF | Primær | `https://www.imf.org/en/News/RSS?Language=ENG` | 404 | – | – | – | IKKE REGISTRER – adressen finnes ikke |

«I kontrakten» betyr at verten står i `source-registry.ts`. Ingen av disse er lagt inn i `rss_feeds` eller `source_library` i produksjon.

## Popularitets- og trendsignaler – hva som faktisk kan måles

Fem ulike ting holdes atskilt og blandes aldri til ett tall. Ingen av dem inngår i kandidatens poengsum.

| Signal | Kilde | Målt tilgang 9. des. 2026 | Hva tallet er | Hva det ikke er | Kostnad og vilkår | Vurdering |
|---|---|---|---|---|---|---|
| Egen søkesynlighet | Google Search Console (finnes) | Daglig synk, 56 komplette dager | MÅLT: klikk og visninger for **våre egne sider** | Ikke samlet søke- eller markedsetterspørsel; sier ingenting om temaer vi ikke dekker | Gratis | Brukes som `gscVisibility`; fortsatt kun observasjon |
| Mediedekning | Registrerte feeder | Måles i hver innsamling | MÅLT i utvalget: antall registrerte kilder som omtaler samme hendelse | Ikke lesertall | Gratis | I bruk (`corroboration`) |
| Mediedekning globalt | GDELT DOC 2.0 | **429 på tre forsøk** («one request every 5 seconds») | Ville vært antall omtaler over tid | – | Gratis, streng rategrense | UBEKREFTET tilgang. Ikke integrer før et kall har lyktes; i så fall ett kall per kvalifisert kandidat, lagret |
| Ekstern popularitet (teknologi) | Hacker News – Algolia `…/api/v1/search?tags=front_page` og Firebase `…/v0/item/<id>.json` | 200, begge | MÅLT: poeng og antall kommentarer per sak | Ikke norsk, ikke finanspublikum | Gratis, ingen nøkkel | Egnet: ett kall henter forsiden (30 saker). Lagres og matches mot kandidater på lenke |
| Søkeinteresse | Google Trends daglig RSS, `geo=NO` og `geo=US` | 200, 10 saker hver | INDIREKTE: rangert liste med grove intervaller («100+», «200+») | Ikke søkevolum; brede temaer, sjelden finans | Gratis feed, vilkår ikke kontrollert | Egnet som svakt signal: to kall per time dekker begge lister |
| Sidevisninger på Wikipedia | Wikimedia REST | 200 | INDIREKTE: målte visninger av en artikkel | Ikke søkeetterspørsel | Gratis, åpent | Egnet for evergreen og Academy |
| Samlet markeds- og søkeetterspørsel | – | Finnes ikke i systemet | – | – | Krever betalt verktøy | UKJENT. Står som `marketDemand: "unknown"` |

Innhenting, når det godkjennes: lette signaler hentes samlet (ett kall per signalkilde per innsamling), lagres i eksisterende `datasets`, og detaljert kildeevidens leses bare for kandidater som allerede er kvalifisert. Ingen betalte abonnement, ingen masseskraping.

Mulighetsrommet («viktig internasjonalt, lite dekket på norsk») kan i dag bare vises som: kvalifisert internasjonal hendelse der ingen registrert norsk kilde har samme sak i utvalget, og der vi selv ikke har dekket den. I prøven gjaldt det alle sju indirekte kandidatene. Det er en observasjon i vårt eget utvalg, ikke en måling av norsk mediedekning.

## Duplikater mot dagens registre

- `rss_feeds` har 38 rader, 9 aktive. Ingen av primærkildene finnes der fra før.
- Inaktive dubletter av samme utgiver finnes allerede (Reuters ×4, Entrepreneur ×2, Finextra ×2, Forbes Crypto ×2, Investopedia ×2, MarketWatch ×2, The Block ×2). De røres ikke.
- `data_sources` har allerede Norges Bank (valutakurs-API) og SSB (statistikkbank-API). Feedene er nye innganger til samme utgivere, ikke nye utgivere.
- `source_library` og `datasets` er tomme.

## Kildekontrakt

Kontrakten ligger i `supabase/functions/fetch-and-process-feeds/source-registry.ts` og er det eneste stedet som avgjør om en kilde kan brukes:

- En adresse som ikke tilhører en registrert kilde, ignoreres.
- Sekundærkilder (presse) brukes bare til oppdagelse og bekreftelse, aldri som eneste grunnlag og aldri til autopublisering.
- Bare primærkilder med dokumenterte vilkår (side, dato, ordlyd, unntak) og sider innenfor oppgitt sidetype kan gi automatisk publisering: Norges Bank, SSB, SEC og Federal Reserve.
- Internasjonale hendelser kvalifiserer gjennom dokumentert indirekte norsk relevans, ikke bare når Norge nevnes.
- Ubekreftede rettigheter gir alltid REVIEW_REQUIRED.

## Registrering (ikke kjørt)

`sql/04-source-registration.sql` legger inn feedene som inaktive og fyller kildebiblioteket. `sql/05-source-activation.sql` slår på de fem godkjente feedene. Timeinnsamlingen henter 7 feeder per kjøring etter eldst-først, så de nye går inn i rotasjonen uten AI-kall.

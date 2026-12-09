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
| Google Search Console (finnes) | intern synk | – | MÅLT: egne klikk og visninger | Gratis | Eneste målte etterspørselssignal; fortsatt kun observasjon |

## Rettigheter – hva som er bekreftet

| Kilde | Side | Funnet tekst |
|---|---|---|
| SSB | `https://www.ssb.no/diverse/lisens` | «Creative Commons Navngivelse 4…» |
| Norges Bank | `https://www.norges-bank.no/Opphavsrett/` | «…tillatt å kopiere materiale fra Norges Banks nettsider … dersom Norges Bank oppgis som kilde» |
| SEC | `https://www.sec.gov/about/privacy-information` | «…considered public information and may be copied or further distributed … without the SEC's permission» |
| Federal Reserve | `https://www.federalreserve.gov/disclaimer.htm` | «…information on Board's website is in the public domain and may be copied and distributed without permission» |
| Finanstilsynet, Regjeringen.no, ECB | – | Ikke bekreftet. Kildene er derfor ikke godkjent for autopublisering. |

Uansett lisens: artikler skrives selvstendig med kildehenvisning. Ingen tekst eller bilder kopieres, og bilder hentes aldri fra kilden.

## Duplikater mot dagens registre

- `rss_feeds` har 38 rader, 9 aktive. Ingen av primærkildene finnes der fra før.
- Inaktive dubletter av samme utgiver finnes allerede (Reuters ×4, Entrepreneur ×2, Finextra ×2, Forbes Crypto ×2, Investopedia ×2, MarketWatch ×2, The Block ×2). De røres ikke.
- `data_sources` har allerede Norges Bank (valutakurs-API) og SSB (statistikkbank-API). Feedene er nye innganger til samme utgivere, ikke nye utgivere.
- `source_library` og `datasets` er tomme.

## Kildekontrakt

Kontrakten ligger i `supabase/functions/fetch-and-process-feeds/source-registry.ts` og er det eneste stedet som avgjør om en kilde kan brukes:

- En adresse som ikke tilhører en registrert kilde, ignoreres.
- Sekundærkilder (presse) brukes bare til oppdagelse og bekreftelse, aldri som eneste grunnlag og aldri til autopublisering.
- Bare primærkilder med bekreftede rettigheter kan gi automatisk publisering: Norges Bank, SSB, SEC og Federal Reserve.
- Ubekreftede rettigheter gir alltid REVIEW_REQUIRED.

## Registrering (ikke kjørt)

`sql/04-source-registration.sql` legger inn feedene som inaktive og fyller kildebiblioteket. `sql/05-source-activation.sql` slår på de fem godkjente feedene. Timeinnsamlingen henter 7 feeder per kjøring etter eldst-først, så de nye går inn i rotasjonen uten AI-kall.

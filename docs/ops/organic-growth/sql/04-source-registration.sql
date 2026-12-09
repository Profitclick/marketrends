-- NOT APPLIED. Data-only registration of verified sources, run after separate approval.
-- Idempotent: a feed or library entry that already exists (same URL) is left untouched.
-- Every feed is inserted INACTIVE; 05-source-activation.sql switches the approved ones on.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
INSERT INTO public.rss_feeds (name, url, active)
SELECT v.name, v.url, false
  FROM (VALUES
    ('Norges Bank – pressemeldinger', 'https://www.norges-bank.no/RSS/Pressemeldinger---Norges-Bank/'),
    ('Norges Bank – foredrag og taler', 'https://www.norges-bank.no/RSS/Foredrag-og-taler---Norges-Bank/'),
    ('Statistisk sentralbyrå', 'https://www.ssb.no/rss'),
    ('SEC Press Releases', 'https://www.sec.gov/news/pressreleases.rss'),
    ('Federal Reserve Press Releases', 'https://www.federalreserve.gov/feeds/press_all.xml'),
    ('Finanstilsynet', 'https://www.finanstilsynet.no/rss/nyheter/'),
    ('Regjeringen.no', 'https://www.regjeringen.no/no/rss/Rss/2581966/'),
    ('ECB Press', 'https://www.ecb.europa.eu/rss/press.html'),
    ('E24', 'https://e24.no/rss2/'),
    ('Kode24', 'https://www.kode24.no/?lab_viewport=rss')
  ) AS v(name, url)
 WHERE NOT EXISTS (SELECT 1 FROM public.rss_feeds f WHERE f.url = v.url);

INSERT INTO public.source_library (name, url, source_type, resource_type, region, authority_score, description, metadata)
SELECT v.name, v.url, v.source_type, 'feed', v.region, NULL, v.description,
       jsonb_build_object('contract_id', v.contract_id, 'rights', v.rights, 'auto_publish', v.auto_publish,
                          'verified_at', '2026-12-09', 'authority', 'editorial judgement, not measured',
                          'popularity', 'unknown')
  FROM (VALUES
    ('Norges Bank', 'https://www.norges-bank.no/RSS/Pressemeldinger---Norges-Bank/', 'primary', 'NO', 'Sentralbankens pressemeldinger', 'norges-bank', 'reuse_with_source', true),
    ('Statistisk sentralbyrå', 'https://www.ssb.no/rss', 'primary', 'NO', 'Offisiell statistikk', 'ssb', 'open_licence', true),
    ('U.S. Securities and Exchange Commission', 'https://www.sec.gov/news/pressreleases.rss', 'primary', 'US', 'Pressemeldinger', 'sec', 'open_licence', true),
    ('Federal Reserve Board', 'https://www.federalreserve.gov/feeds/press_all.xml', 'primary', 'US', 'Pressemeldinger', 'federal-reserve', 'open_licence', true),
    ('Finanstilsynet', 'https://www.finanstilsynet.no/rss/nyheter/', 'primary', 'NO', 'Tilsynsnyheter', 'finanstilsynet', 'unverified', false),
    ('Regjeringen.no', 'https://www.regjeringen.no/no/rss/Rss/2581966/', 'primary', 'NO', 'Alt innhold', 'regjeringen', 'unverified', false),
    ('European Central Bank', 'https://www.ecb.europa.eu/rss/press.html', 'primary', 'EU', 'Presse, taler og intervjuer', 'ecb', 'unverified', false)
  ) AS v(name, url, source_type, region, description, contract_id, rights, auto_publish)
 WHERE NOT EXISTS (SELECT 1 FROM public.source_library s WHERE s.url = v.url);
COMMIT;

-- Rollback (only rows this file added, and only while they are still inactive / untouched):
-- BEGIN;
-- DELETE FROM public.rss_feeds WHERE active IS NOT TRUE AND last_fetched IS NULL AND url IN (<the ten URLs above>);
-- DELETE FROM public.source_library WHERE metadata->>'verified_at' = '2026-12-09';
-- COMMIT;

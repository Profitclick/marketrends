-- NOT APPLIED. Switches on the five feeds approved for the pilot. The hourly collector
-- stays fetch-only: this adds no AI calls. Rollback: the same statement with active = false.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
UPDATE public.rss_feeds SET active = true
 WHERE active IS NOT TRUE AND url IN (
   'https://www.norges-bank.no/RSS/Pressemeldinger---Norges-Bank/',
   'https://www.norges-bank.no/RSS/Foredrag-og-taler---Norges-Bank/',
   'https://www.ssb.no/rss',
   'https://www.sec.gov/news/pressreleases.rss',
   'https://www.federalreserve.gov/feeds/press_all.xml');
COMMIT;

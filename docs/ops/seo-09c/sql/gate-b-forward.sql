-- SEO-09C GATE B – forward entity repair for comparison_pages (revised in SEO-09C.1)
--
-- OPERATIONAL ARTIFACT. NOT A MIGRATION. Never place this file in a migrations folder.
-- Run only after separate, explicit production approval, and only after the GATE A
-- content update has been applied and verified (the content hashes below are the
-- approved GATE A baseline, see docs/ops/seo-09c/README.md).
--
-- Run the whole file on ONE database connection, for example:
--   psql -v ON_ERROR_STOP=1 -f gate-b-forward.sql
-- Any failed check raises an exception, which aborts the transaction; nothing is written.
--
-- Changes exactly: entity_a_id / entity_b_id on three rows (five references).
-- The existing trigger trg_comparison_updated sets updated_at = now() on those rows.
-- The trigger is not disabled.
-- Idempotent: a second run against the verified end state changes zero rows.
--
-- OUTPUT TO KEEP: three lines "SEO09C_POSTOP <slug> <row token> <updated_at UTC>", as
-- NOTICE and as a result set. They are the exact post-operative baseline. The rollback
-- file refuses to run without these three row tokens.
--
-- Serialisation (identical in gate-b-forward.sql and gate-b-rollback.sql, verified by test):
--   content hash  h    = sha256 over an explicit JSONB object with named fields
--                        (title, content, summary, meta_title, meta_description, faq_json,
--                        pros_cons_json, schema_json, entity_a, entity_b, published).
--                        NULL stays JSON null and every value is bound to its field name,
--                        so NULL/empty and neighbouring fields cannot be confused.
--   row token     post = sha256 over to_jsonb(row): every column by name, including
--                        entity_a_id, entity_b_id, created_at, updated_at, embedded_at, embedding.
--   The transaction runs with TimeZone = UTC so timestamps serialise identically everywhere.

BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SET LOCAL TimeZone = 'UTC';

DO $seo09c$
DECLARE
  tgt CONSTANT jsonb := '[
    {"id":"a065b96d-a1d9-4dc9-b4de-595232e5ce71","slug":"chatgpt-vs-claude","a":"863a6a5c-79f7-4a2e-bb91-7b16ab21c381","b":"694cb358-bae7-44e8-876a-dc10a1d3de95","h":"978a490dcc2d2df4ef3dcd20a885d451c9e26b907524d2a253d6ad2282b69e8f"},
    {"id":"c74c4327-647d-4f68-8d3f-f0f4d1d1654d","slug":"nvidia-vs-amd","a":"bbda4af7-ff76-4b70-8d1f-1d507fc3a136","b":null,"h":"486b47e8083a0cdcb38d061a8ac34a8a23cff74cb471687b2732bc2d26577976"},
    {"id":"0e8ac83f-32e1-4982-b401-dfca98b71702","slug":"openai-vs-anthropic","a":"0610fb12-3dac-4830-aa5d-ed83b33b09ae","b":"c379eb03-b1d5-40d1-86a7-ab3635b15088","h":"37710c6137e364fe0f6f2551d83ec875de36482acf81392142c285264ebbe82c"}
  ]';
  n int;
  n_initial int;
  n_final int;
  changed int := 0;
  entities_before bigint;
  others_before text;
  others_after text;
  r record;
BEGIN
  -- Repeated here so they also hold if the block is sent as a single statement.
  PERFORM set_config('lock_timeout', '3s', true);
  PERFORM set_config('statement_timeout', '15s', true);
  PERFORM set_config('TimeZone', 'UTC', true);

  -- P1: the five entities exist with the expected name and type.
  SELECT count(*) INTO n
    FROM public.entities e
    JOIN (VALUES
      ('863a6a5c-79f7-4a2e-bb91-7b16ab21c381'::uuid, 'ChatGPT',   'product'),
      ('694cb358-bae7-44e8-876a-dc10a1d3de95'::uuid, 'Claude',    'product'),
      ('bbda4af7-ff76-4b70-8d1f-1d507fc3a136'::uuid, 'Nvidia',    'company'),
      ('0610fb12-3dac-4830-aa5d-ed83b33b09ae'::uuid, 'OpenAI',    'company'),
      ('c379eb03-b1d5-40d1-86a7-ab3635b15088'::uuid, 'Anthropic', 'company')
    ) AS v(id, name, type) ON e.id = v.id AND e.name = v.name AND e.type = v.type;
  IF n <> 5 THEN RAISE EXCEPTION 'SEO-09C P1 failed: % of 5 entities verified', n; END IF;

  -- P2: the AI entity seeds that make the three pages qualify still exist.
  SELECT count(DISTINCT node_id) INTO n
    FROM public.cluster_seed_nodes
   WHERE cluster_slug = 'ai' AND node_type = 'entity'
     AND node_id IN ('863a6a5c-79f7-4a2e-bb91-7b16ab21c381',
                     'bbda4af7-ff76-4b70-8d1f-1d507fc3a136',
                     '0610fb12-3dac-4830-aa5d-ed83b33b09ae',
                     'c379eb03-b1d5-40d1-86a7-ab3635b15088');
  IF n <> 4 THEN RAISE EXCEPTION 'SEO-09C P2 failed: % of 4 AI seeds verified', n; END IF;

  -- P8: AMD still has no entity, so its reference must stay NULL.
  SELECT count(*) INTO n
    FROM public.entities e
   WHERE lower(e.name) IN ('amd', 'advanced micro devices')
      OR EXISTS (SELECT 1 FROM unnest(e.aliases) AS al
                  WHERE lower(al) IN ('amd', 'advanced micro devices'));
  IF n <> 0 THEN RAISE EXCEPTION 'SEO-09C P8 failed: an AMD entity now exists (% rows); manual review required', n; END IF;

  -- P3: lock the three rows in stable order.
  SELECT count(*) INTO n FROM (
    SELECT c.id FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.id
       FOR UPDATE
  ) locked;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C P3 failed: locked % of 3 rows', n; END IF;

  -- P4/P5: exact id, slug, publication status and approved content baseline.
  SELECT count(*) INTO n
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, h text) ON c.id = t.id
   WHERE c.slug = t.slug AND c.published
     AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C P4/P5 failed: % of 3 rows match the approved baseline', n; END IF;

  -- P6/P7: all three rows are in the original state, or all three in the end state.
  SELECT count(*) FILTER (WHERE c.entity_a_id IS NULL AND c.entity_b_id IS NULL),
         count(*) FILTER (WHERE c.entity_a_id = t.a AND c.entity_b_id IS NOT DISTINCT FROM t.b)
    INTO n_initial, n_final
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, a uuid, b uuid) ON c.id = t.id;

  -- Snapshot of everything this operation must not touch.
  SELECT count(*) INTO entities_before FROM public.entities;
  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_before
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));

  IF n_final = 3 THEN
    RAISE NOTICE 'SEO-09C GATE B: end state already present, nothing to change';
  ELSIF n_initial = 3 THEN
    UPDATE public.comparison_pages c
       SET entity_a_id = t.a, entity_b_id = t.b
      FROM jsonb_to_recordset(tgt) AS t(id uuid, slug text, a uuid, b uuid, h text)
     WHERE c.id = t.id AND c.slug = t.slug AND c.published
       AND c.entity_a_id IS NULL AND c.entity_b_id IS NULL
       AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 3 THEN RAISE EXCEPTION 'SEO-09C update failed: changed % rows, expected 3', changed; END IF;
  ELSE
    RAISE EXCEPTION 'SEO-09C P6/P7 failed: mixed state (% original, % final of 3 rows)', n_initial, n_final;
  END IF;

  -- Postconditions, verified before COMMIT.
  SELECT count(*) INTO n
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, a uuid, b uuid, h text) ON c.id = t.id
   WHERE c.slug = t.slug AND c.published
     AND c.entity_a_id = t.a AND c.entity_b_id IS NOT DISTINCT FROM t.b
     AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C postcondition failed: % of 3 rows in the exact end state', n; END IF;

  SELECT count(c.entity_a_id) + count(c.entity_b_id) INTO n
    FROM public.comparison_pages c
   WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));
  IF n <> 5 THEN RAISE EXCEPTION 'SEO-09C postcondition failed: % of 5 references filled', n; END IF;

  SELECT count(*) INTO n FROM public.comparison_pages
   WHERE id = 'c74c4327-647d-4f68-8d3f-f0f4d1d1654d' AND entity_b_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'SEO-09C postcondition failed: AMD reference is not NULL'; END IF;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_after
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));
  IF others_after IS DISTINCT FROM others_before THEN
    RAISE EXCEPTION 'SEO-09C postcondition failed: other comparison rows changed';
  END IF;

  SELECT count(*) INTO n FROM public.entities;
  IF n <> entities_before THEN RAISE EXCEPTION 'SEO-09C postcondition failed: entity count changed'; END IF;

  -- Exact state of the three rows after this run, including updated_at.
  FOR r IN
    SELECT c.slug, encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') AS post, c.updated_at
      FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.slug
  LOOP
    RAISE NOTICE 'SEO09C_POSTOP % % %', r.slug, r.post, to_char(r.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  END LOOP;

  RAISE NOTICE 'SEO-09C GATE B forward: % rows changed', changed;
END
$seo09c$;

-- The same state as a result set, still inside the transaction.
SELECT 'SEO09C_POSTOP ' || c.slug || ' ' || encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') || ' ' || to_char(c.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  FROM public.comparison_pages c
 WHERE c.id IN ('a065b96d-a1d9-4dc9-b4de-595232e5ce71', 'c74c4327-647d-4f68-8d3f-f0f4d1d1654d', '0e8ac83f-32e1-4982-b401-dfca98b71702')
 ORDER BY c.slug;

COMMIT;

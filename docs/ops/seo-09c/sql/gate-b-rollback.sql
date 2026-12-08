-- SEO-09C GATE B – conditional rollback of the entity repair (revised in SEO-09C.1)
--
-- OPERATIONAL ARTIFACT. NOT A MIGRATION. Never place this file in a migrations folder.
-- Run only after separate, explicit approval, on ONE database connection:
--   psql -v ON_ERROR_STOP=1 -f gate-b-rollback.sql
--
-- REQUIRED BEFORE USE: replace the three POSTOP_TOKEN_REQUIRED_<slug> values below with
-- the row tokens printed by gate-b-forward.sql ("SEO09C_POSTOP <slug> <row token> ...").
-- With a placeholder left in place the rollback aborts and writes nothing.
--
-- Restores the five references to NULL on the same three rows, and only if every row is
-- byte-for-byte in the verified post-operative state: same content, same references and
-- same updated_at as the forward run reported. Any later change to one of the three
-- rows, even one that only moves updated_at, makes the rollback abort.
--
-- Documented limitation: trg_comparison_updated sets updated_at = now() on UPDATE, so the
-- original updated_at values cannot be restored. The trigger is not disabled.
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
    {"id":"a065b96d-a1d9-4dc9-b4de-595232e5ce71","slug":"chatgpt-vs-claude","a":"863a6a5c-79f7-4a2e-bb91-7b16ab21c381","b":"694cb358-bae7-44e8-876a-dc10a1d3de95","h":"978a490dcc2d2df4ef3dcd20a885d451c9e26b907524d2a253d6ad2282b69e8f","post":"POSTOP_TOKEN_REQUIRED_chatgpt-vs-claude"},
    {"id":"c74c4327-647d-4f68-8d3f-f0f4d1d1654d","slug":"nvidia-vs-amd","a":"bbda4af7-ff76-4b70-8d1f-1d507fc3a136","b":null,"h":"486b47e8083a0cdcb38d061a8ac34a8a23cff74cb471687b2732bc2d26577976","post":"POSTOP_TOKEN_REQUIRED_nvidia-vs-amd"},
    {"id":"0e8ac83f-32e1-4982-b401-dfca98b71702","slug":"openai-vs-anthropic","a":"0610fb12-3dac-4830-aa5d-ed83b33b09ae","b":"c379eb03-b1d5-40d1-86a7-ab3635b15088","h":"37710c6137e364fe0f6f2551d83ec875de36482acf81392142c285264ebbe82c","post":"POSTOP_TOKEN_REQUIRED_openai-vs-anthropic"}
  ]';
  n int;
  n_initial int;
  n_final int;
  n_tokens int;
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

  -- State: all three rows already restored, or all three in the verified post-operative state.
  SELECT count(*) FILTER (WHERE c.entity_a_id IS NULL AND c.entity_b_id IS NULL),
         count(*) FILTER (WHERE c.entity_a_id = t.a AND c.entity_b_id IS NOT DISTINCT FROM t.b
                            AND encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') = t.post),
         count(*) FILTER (WHERE t.post ~ '^[0-9a-f]{64}$')
    INTO n_initial, n_final, n_tokens
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, a uuid, b uuid, post text) ON c.id = t.id;

  SELECT count(*) INTO entities_before FROM public.entities;
  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_before
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));

  IF n_initial = 3 THEN
    RAISE NOTICE 'SEO-09C GATE B rollback: references already NULL, nothing to change';
  ELSIF n_tokens <> 3 THEN
    RAISE EXCEPTION 'SEO-09C rollback refused: post-operative baseline missing (% of 3 row tokens supplied)', n_tokens;
  ELSIF n_final = 3 THEN
    UPDATE public.comparison_pages c
       SET entity_a_id = NULL, entity_b_id = NULL
      FROM jsonb_to_recordset(tgt) AS t(id uuid, slug text, a uuid, b uuid, post text)
     WHERE c.id = t.id AND c.slug = t.slug AND c.published
       AND c.entity_a_id = t.a AND c.entity_b_id IS NOT DISTINCT FROM t.b
       AND encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') = t.post;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 3 THEN RAISE EXCEPTION 'SEO-09C rollback failed: changed % rows, expected 3', changed; END IF;
  ELSE
    RAISE EXCEPTION 'SEO-09C rollback refused: % of 3 rows match the verified post-operative baseline (% already restored); a row changed after the forward run', n_final, n_initial;
  END IF;

  -- Postconditions, verified before COMMIT.
  SELECT count(*) INTO n
    FROM public.comparison_pages c
    JOIN jsonb_to_recordset(tgt) AS t(id uuid, slug text, h text) ON c.id = t.id
   WHERE c.slug = t.slug AND c.published
     AND c.entity_a_id IS NULL AND c.entity_b_id IS NULL
     AND encode(sha256(convert_to(jsonb_build_object(
             'title', c.title, 'content', c.content, 'summary', c.summary,
             'meta_title', c.meta_title, 'meta_description', c.meta_description,
             'faq_json', c.faq_json, 'pros_cons_json', c.pros_cons_json, 'schema_json', c.schema_json,
             'entity_a', c.entity_a, 'entity_b', c.entity_b, 'published', c.published)::text, 'UTF8')), 'hex') = t.h;
  IF n <> 3 THEN RAISE EXCEPTION 'SEO-09C rollback postcondition failed: % of 3 rows restored', n; END IF;

  SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex'), ',' ORDER BY c.id), ''), 'UTF8')), 'hex')
    INTO others_after
    FROM public.comparison_pages c
   WHERE c.id NOT IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid));
  IF others_after IS DISTINCT FROM others_before THEN
    RAISE EXCEPTION 'SEO-09C rollback postcondition failed: other comparison rows changed';
  END IF;

  SELECT count(*) INTO n FROM public.entities;
  IF n <> entities_before THEN RAISE EXCEPTION 'SEO-09C rollback postcondition failed: entity count changed'; END IF;

  -- Exact state of the three rows after this run, including updated_at.
  FOR r IN
    SELECT c.slug, encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') AS post, c.updated_at
      FROM public.comparison_pages c
     WHERE c.id IN (SELECT t.id FROM jsonb_to_recordset(tgt) AS t(id uuid))
     ORDER BY c.slug
  LOOP
    RAISE NOTICE 'SEO09C_ROLLEDBACK % % %', r.slug, r.post, to_char(r.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  END LOOP;

  RAISE NOTICE 'SEO-09C GATE B rollback: % rows changed', changed;
END
$seo09c$;

-- The same state as a result set, still inside the transaction.
SELECT 'SEO09C_ROLLEDBACK ' || c.slug || ' ' || encode(sha256(convert_to(to_jsonb(c)::text, 'UTF8')), 'hex') || ' ' || to_char(c.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  FROM public.comparison_pages c
 WHERE c.id IN ('a065b96d-a1d9-4dc9-b4de-595232e5ce71', 'c74c4327-647d-4f68-8d3f-f0f4d1d1654d', '0e8ac83f-32e1-4982-b401-dfca98b71702')
 ORDER BY c.slug;

COMMIT;

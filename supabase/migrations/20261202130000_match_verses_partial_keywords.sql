-- The keyword half of match_verses ranks verses by how many of the query's meaningful words they
-- contain, instead of requiring every word. Natural questions ("What does the Bible say about hope in
-- hard times?") used to find nothing while no verse has an embedding. The vector half, the signature
-- and the grants are unchanged.

CREATE OR REPLACE FUNCTION public.match_verses(
  query_embedding vector(1536), query_text text, p_version_id uuid, match_count int DEFAULT 12
) RETURNS TABLE (id bigint, book text, chapter int, verse int, text text, score double precision)
LANGUAGE sql STABLE SET search_path = public AS $fn$
  WITH bounds AS (SELECT LEAST(GREATEST(COALESCE(match_count, 12), 1), 50) AS n),
  parts AS (
    -- websearch exclusions (-word, -"a phrase") are taken out of the words to match
    SELECT
      regexp_replace(COALESCE(query_text, ''), '(^|\s)-("[^"]*"?|\S+)', ' ', 'g') AS wanted,
      (SELECT string_agg(m[2], ' or ')
         FROM regexp_matches(COALESCE(query_text, ''), '(^|\s)-("[^"]*"?|\S+)', 'g') AS m) AS unwanted
  ),
  terms AS (
    SELECT
      ARRAY(
        SELECT w.lexeme FROM unnest(to_tsvector('english', p.wanted)) AS w
        -- question phrasing that the english stop list keeps
        WHERE w.lexeme <> ALL (ARRAY[
          'bibl', 'biblic', 'scriptur', 'vers', 'passag', 'say', 'tell', 'teach', 'mean', 'explain',
          'talk', 'read', 'feel', 'felt', 'someon', 'someth', 'anyth', 'anyon', 'everyth', 'thing',
          'deal', 'handl', 'cope', 'stop', 'find', 'get', 'know', 'want', 'would', 'could', 'might',
          'must', 'also', 'realli', 'pleas', 'm', 've', 'll', 're', 'doesn', 'didn', 'isn', 'aren',
          'wasn', 'won', 'wouldn', 'couldn', 'shouldn'])
        ORDER BY w.positions[1] LIMIT 32
      ) AS lexemes,
      CASE WHEN p.wanted ~ '\w' THEN websearch_to_tsquery('english', p.wanted) END AS whole,
      CASE WHEN p.unwanted ~ '\w' THEN websearch_to_tsquery('english', p.unwanted) END AS excluded
    FROM parts p
  ),
  q AS (
    SELECT t.lexemes, t.whole, t.excluded,
      ARRAY(SELECT '''' || replace(replace(l, '\', '\\'), '''', '''''') || ''''
            FROM unnest(t.lexemes) AS l) AS quoted
    FROM terms t
    WHERE query_text IS NOT NULL AND cardinality(t.lexemes) > 0
  ),
  -- one row per word and verse that has it, answered by the full-text index without parsing verses
  word_hits AS (
    SELECT l.lexeme, v.id, length(v.text) AS len
    FROM q, unnest(q.lexemes, q.quoted) AS l(lexeme, quoted),
    LATERAL (
      SELECT v.id, v.text FROM public.verses v
      WHERE v.version_id = p_version_id AND to_tsvector('english', v.text) @@ l.quoted::tsquery
    ) AS v
  ),
  -- rarer words weigh more, up to words found in about 200 of the 31,102 verses of a full Bible
  weights AS (
    SELECT lexeme, LEAST(ln(31102.0 / count(*)), 5.0) AS w FROM word_hits GROUP BY lexeme
  ),
  excluded_ids AS (
    SELECT v.id FROM public.verses v, q
    WHERE numnode(q.excluded) > 0
      AND v.version_id = p_version_id AND to_tsvector('english', v.text) @@ q.excluded
  ),
  -- the query as websearch reads it: every word, quoted phrases in order
  whole_ids AS (
    SELECT v.id FROM public.verses v, q
    WHERE numnode(q.whole) > 0
      AND v.version_id = p_version_id AND to_tsvector('english', v.text) @@ q.whole
  ),
  -- only these are parsed, to rank by word density; short verses first among equals
  shortlist AS MATERIALIZED (
    SELECT h.id,
      sum(w.w) / (SELECT sum(w) FROM weights) AS coverage,
      h.id IN (SELECT id FROM whole_ids) AS has_whole
    FROM word_hits h JOIN weights w USING (lexeme)
    WHERE h.id NOT IN (SELECT id FROM excluded_ids)
    GROUP BY h.id
    ORDER BY coverage DESC, has_whole DESC, min(h.len), h.id
    LIMIT 200
  ),
  fts AS (
    SELECT v.id, v.book, v.chapter, v.verse, v.text,
      -- at most 0.2 like ts_rank before, so meaning matches still lead once embeddings exist
      (0.1 * s.coverage
       + CASE WHEN s.has_whole THEN 0.05 ELSE 0 END
       + 0.05 * LEAST(ts_rank_cd(to_tsvector('english', v.text),
                                 array_to_string(q.quoted, ' | ')::tsquery, 1), 1)
      )::double precision AS s
    FROM shortlist s JOIN public.verses v ON v.id = s.id, q
    ORDER BY s DESC, v.id LIMIT (SELECT n FROM bounds) * 4
  ),
  vec AS (
    SELECT v.id, v.book, v.chapter, v.verse, v.text,
      (1 - (v.embedding <=> query_embedding))::double precision AS s
    FROM public.verses v, bounds
    WHERE v.version_id = p_version_id
      AND query_embedding IS NOT NULL AND v.embedding IS NOT NULL
    ORDER BY v.embedding <=> query_embedding LIMIT (SELECT n FROM bounds) * 4
  ),
  merged AS (
    SELECT id, book, chapter, verse, text, s FROM fts
    UNION ALL SELECT id, book, chapter, verse, text, s FROM vec
  )
  SELECT id, book, chapter, verse, text, MAX(s) AS score
  FROM merged GROUP BY id, book, chapter, verse, text
  ORDER BY score DESC, id LIMIT (SELECT n FROM bounds);
$fn$;
REVOKE EXECUTE ON FUNCTION public.match_verses(vector, text, uuid, int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.match_verses(vector, text, uuid, int) TO authenticated, service_role;

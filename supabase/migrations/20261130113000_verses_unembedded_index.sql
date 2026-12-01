-- The embed-verses job reads the next verses without an embedding, in id order. This
-- index holds only those rows, so each batch stays cheap as the table fills up.
CREATE INDEX IF NOT EXISTS verses_unembedded_idx
  ON public.verses (id)
  WHERE embedding IS NULL;

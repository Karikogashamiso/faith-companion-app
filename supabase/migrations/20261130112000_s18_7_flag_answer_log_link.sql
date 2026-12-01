-- S18.7: a report points at the study log row it is about. The flag-answer Edge
-- Function copies the question, answer and references from that row (it must belong to
-- the caller), so clients no longer insert reports themselves. One report per answer.
ALTER TABLE public.flagged_answers
  ADD COLUMN log_id uuid REFERENCES public.ai_study_logs (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX flagged_answers_log_id_key
  ON public.flagged_answers (log_id)
  WHERE log_id IS NOT NULL;

DROP POLICY IF EXISTS "user inserts own flags" ON public.flagged_answers;
REVOKE ALL ON public.flagged_answers FROM anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.flagged_answers FROM authenticated;

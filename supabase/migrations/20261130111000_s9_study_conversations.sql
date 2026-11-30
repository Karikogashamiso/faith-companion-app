-- S9: study conversations live on the server. Each log row written by the ask-study
-- Edge Function belongs to a conversation; the function builds the model's context only
-- from the caller's own rows of that conversation. Rows written before this have no
-- conversation.
ALTER TABLE public.ai_study_logs ADD COLUMN conversation_id uuid;

CREATE INDEX ai_study_logs_conversation_idx
  ON public.ai_study_logs (user_id, conversation_id, created_at DESC)
  WHERE conversation_id IS NOT NULL;

-- Log rows are written by the server only (service role), so a client cannot add
-- turns, answers or crisis levels of its own. Users keep reading their own rows.
DROP POLICY IF EXISTS "insert own ai logs" ON public.ai_study_logs;
REVOKE ALL ON public.ai_study_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.ai_study_logs FROM authenticated;

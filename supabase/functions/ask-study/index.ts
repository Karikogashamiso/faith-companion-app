import { aiConfig, chat } from "../_shared/ai-provider.ts";
import {
  MAX_OUTPUT_TOKENS,
  STUDY_HISTORY_CHARS_PER_MESSAGE,
  STUDY_HISTORY_TURNS,
} from "../_shared/ai-limits.ts";
import { requireAiEnabled } from "../_shared/ai-profile.ts";
import { requireQuota } from "../_shared/ai-quota.ts";
import { stripUnsanctionedRefs } from "../_shared/bible-refs.ts";
import { CRISIS_RESOURCES, classifyCrisis, PASTORAL_HANDOFF } from "../_shared/crisis-detection.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import {
  embedForRetrieval,
  MATCH_COUNT,
  matchVerses,
  refsOf,
  versionIdByAbbreviation,
} from "../_shared/retrieval.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";
import { type HistoryRow, historyMessages } from "./history.ts";
import { buildSystemPrompt } from "./prompt.ts";

// The client sends the new question and, for a follow-up, the conversation id the
// server returned. Earlier turns are read from the server's own log.
const Input = z
  .object({
    question: z.string().trim().min(3).max(500),
    conversationId: z.string().uuid().optional(),
  })
  .strict();

Deno.serve(
  defineFunction({ name: "ask-study", access: "user", input: Input }, async ({ user, input }) => {
    aiConfig();
    const db = userClient(user.token);
    const { tradition } = await requireAiEnabled(db, user.id);

    let conversationId = input.conversationId;
    let history: HistoryRow[] = [];
    if (conversationId) {
      const { data, error } = await db
        .from("ai_study_logs")
        .select("question, answer")
        .eq("user_id", user.id)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(STUDY_HISTORY_TURNS);
      if (error) throw new ApiError("internal", { cause: error });
      if (!data?.length) {
        throw new ApiError("not_found", {
          message: "This conversation could not be found. Please start a new one.",
        });
      }
      history = (data as HistoryRow[]).reverse();
    } else {
      conversationId = crypto.randomUUID();
    }

    const quota = await requireQuota(user.id, "ask");
    const crisis = classifyCrisis(input.question);

    const versionId = await versionIdByAbbreviation(db);
    const embedding = await embedForRetrieval(input.question, "ask-study");
    const candidates = await matchVerses(db, {
      embedding,
      text: input.question,
      versionId,
      count: MATCH_COUNT.ask,
    });
    const allowed = refsOf(candidates);

    const { text, model } = await chat({
      feature: "ask-study",
      maxTokens: MAX_OUTPUT_TOKENS.ask,
      messages: [
        { role: "system", content: buildSystemPrompt({ tradition, crisis, candidates }) },
        ...historyMessages(history, STUDY_HISTORY_CHARS_PER_MESSAGE),
        { role: "user", content: input.question },
      ],
    });

    const { clean, stripped } = stripUnsanctionedRefs(text, allowed);
    const preamble =
      crisis === "crisis" ? CRISIS_RESOURCES : crisis === "pastoral" ? PASTORAL_HANDOFF : null;
    const answer = preamble ? `${preamble}\n\n---\n\n${clean}` : clean;

    // Clients cannot write log rows (RLS), so history stays what the server wrote.
    const { data: log, error: logErr } = await adminClient()
      .from("ai_study_logs")
      .insert({
        user_id: user.id,
        conversation_id: conversationId,
        question: input.question,
        tradition,
        crisis_level: crisis,
        retrieved_refs: allowed,
        stripped_refs: stripped,
        answer,
        model,
      })
      .select("id")
      .single();
    if (logErr || !log) throw new ApiError("internal", { cause: logErr });

    return {
      conversationId,
      logId: log.id as string,
      answer,
      candidates: candidates.map(({ book, chapter, verse, text }) => ({
        book,
        chapter,
        verse,
        text,
      })),
      tradition,
      crisis,
      stripped,
      usage: { used: quota.used, limit: quota.limit },
    };
  }),
);

import { requireQuota } from "../_shared/ai-quota.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";

// The report names one of the caller's own answers; its texts come from the log.
const Input = z
  .object({
    logId: z.string().uuid(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

Deno.serve(
  defineFunction({ name: "flag-answer", access: "user", input: Input }, async ({ user, input }) => {
    // RLS shows the caller only their own log rows.
    const { data: log, error } = await userClient(user.token)
      .from("ai_study_logs")
      .select("id, question, answer, retrieved_refs")
      .eq("id", input.logId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new ApiError("internal", { cause: error });
    if (!log) throw new ApiError("not_found", { message: "This answer could not be found." });

    const admin = adminClient();
    const { data: existing, error: existingErr } = await admin
      .from("flagged_answers")
      .select("id")
      .eq("log_id", log.id)
      .maybeSingle();
    if (existingErr) throw new ApiError("internal", { cause: existingErr });
    if (existing) return { ok: true };

    await requireQuota(user.id, "flag");

    // Clients cannot insert reports (RLS); a concurrent duplicate hits the unique index.
    const { error: insertErr } = await admin.from("flagged_answers").insert({
      user_id: user.id,
      log_id: log.id,
      question: log.question,
      answer: log.answer,
      refs: log.retrieved_refs,
      reason: input.reason || null,
    });
    if (insertErr && insertErr.code !== "23505")
      throw new ApiError("internal", { cause: insertErr });
    return { ok: true };
  }),
);

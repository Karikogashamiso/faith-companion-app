import { MAX_OUTPUT_TOKENS } from "../_shared/ai-limits.ts";
import { requireAiEnabled } from "../_shared/ai-profile.ts";
import { aiConfig, chat } from "../_shared/ai-provider.ts";
import { requireQuota } from "../_shared/ai-quota.ts";
import { stripUnsanctionedRefs } from "../_shared/bible-refs.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { refsOf } from "../_shared/retrieval.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";

const Input = z
  .object({
    versionId: z.string().uuid(),
    book: z.string().trim().min(1).max(60),
    chapter: z.number().int().min(1).max(200),
  })
  .strict();

const system = (book: string, chapter: number, block: string) =>
  `You are a warm, trustworthy Scripture study companion. In 3–4 plain-language sentences, summarize THIS chapter for someone reading it: what happens and why it matters. You may reference verses ONLY from the chapter below, written as "Book Chapter:Verse". Never quote or cite any verse outside this chapter, and never invent references. End with one short, practical takeaway.

CHAPTER (${book} ${chapter}):
${block}`;

// A short summary of one chapter, grounded only on its verses. Cached per chapter and
// shared by everyone; only a cache miss calls the model and counts against the cap.
Deno.serve(
  defineFunction(
    { name: "explain-chapter", access: "user", input: Input },
    async ({ user, input }) => {
      const db = userClient(user.token);
      await requireAiEnabled(db, user.id);

      const { data: cached, error: cacheErr } = await db
        .from("chapter_summaries")
        .select("summary")
        .eq("version_id", input.versionId)
        .eq("book", input.book)
        .eq("chapter", input.chapter)
        .maybeSingle();
      if (cacheErr) throw new ApiError("internal", { cause: cacheErr });
      if (cached) return { summary: cached.summary as string, cached: true };

      aiConfig();
      const { data: verses, error: versesErr } = await db
        .from("verses")
        .select("book, chapter, verse, text")
        .eq("version_id", input.versionId)
        .eq("book", input.book)
        .eq("chapter", input.chapter)
        .order("verse");
      if (versesErr) throw new ApiError("internal", { cause: versesErr });
      if (!verses?.length) throw new ApiError("not_found", { message: "Chapter not found." });

      await requireQuota(user.id, "generate");
      const block = verses.map((v) => `[${v.book} ${v.chapter}:${v.verse}] ${v.text}`).join("\n");
      const { text } = await chat({
        feature: "explain-chapter",
        maxTokens: MAX_OUTPUT_TOKENS.explainChapter,
        messages: [
          { role: "system", content: system(input.book, input.chapter, block) },
          { role: "user", content: `Summarize ${input.book} ${input.chapter}.` },
        ],
      });
      const { clean } = stripUnsanctionedRefs(text, refsOf(verses));

      // The shared cache has no client write policy; a parallel miss keeps the first summary.
      const { error: saveErr } = await adminClient().from("chapter_summaries").upsert(
        {
          version_id: input.versionId,
          book: input.book,
          chapter: input.chapter,
          summary: clean,
        },
        { onConflict: "version_id,book,chapter", ignoreDuplicates: true },
      );
      if (saveErr) {
        console.error(
          JSON.stringify({ fn: "explain-chapter", msg: "cache write failed", cause: saveErr }),
        );
      }

      return { summary: clean, cached: false };
    },
  ),
);

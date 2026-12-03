import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import {
  type FallbackReason,
  MATCH_COUNT,
  matchVerses,
  meteredQueryEmbedding,
  RELATED_RESULTS,
} from "../_shared/retrieval.ts";
import { userClient } from "../_shared/supabase.ts";

// The verse is named, not sent: its text (and stored embedding) come from the database.
const Input = z
  .object({
    versionId: z.string().uuid(),
    book: z.string().trim().min(1).max(60),
    chapter: z.number().int().min(1).max(200),
    verse: z.number().int().min(1).max(200),
  })
  .strict();

// "Verses like this": hybrid retrieval around one verse, without the verse itself. A
// verse that already has an embedding needs no provider call and is not counted; one
// without is embedded only for a user with AI on, otherwise keywords.
Deno.serve(
  defineFunction(
    { name: "related-verses", access: "user", input: Input },
    async ({ user, input }) => {
      const db = userClient(user.token);
      const { data: source, error } = await db
        .from("verses")
        .select("id, text, embedding")
        .eq("version_id", input.versionId)
        .eq("book", input.book)
        .eq("chapter", input.chapter)
        .eq("verse", input.verse)
        .maybeSingle();
      if (error) throw new ApiError("internal", { cause: error });
      if (!source) throw new ApiError("not_found", { message: "Verse not found." });

      let embedding: number[] | string | null = (source.embedding as string | null) ?? null;
      let fallback: FallbackReason = null;
      if (!embedding) {
        ({ embedding, fallback } = await meteredQueryEmbedding(
          db,
          user.id,
          source.text,
          "related-verses",
        ));
      }

      const hits = await matchVerses(db, {
        embedding,
        text: source.text,
        versionId: input.versionId,
        count: MATCH_COUNT.related,
      });
      const results = hits
        .filter((h) => h.id !== source.id)
        .slice(0, RELATED_RESULTS)
        .map(({ id, book, chapter, verse, text }) => ({ id, book, chapter, verse, text }));
      return { results, mode: embedding ? "meaning" : "keyword", fallback };
    },
  ),
);

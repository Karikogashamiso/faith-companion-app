import { z } from "../_shared/deps.ts";
import { defineFunction } from "../_shared/handler.ts";
import {
  MATCH_COUNT,
  matchVerses,
  meteredQueryEmbedding,
  versionIdByAbbreviation,
} from "../_shared/retrieval.ts";
import { userClient } from "../_shared/supabase.ts";

const Input = z.object({ query: z.string().trim().min(2).max(300) }).strict();

// Meaning search: embed the query and run the hybrid retrieval. With AI off, without a
// provider or over the daily cap it still answers, from keyword matching, and says so.
Deno.serve(
  defineFunction(
    { name: "search-verses", access: "user", input: Input },
    async ({ user, input }) => {
      const db = userClient(user.token);
      const versionId = await versionIdByAbbreviation(db);
      const { embedding, fallback } = await meteredQueryEmbedding(
        db,
        user.id,
        input.query,
        "search-verses",
      );
      const results = await matchVerses(db, {
        embedding,
        text: input.query,
        versionId,
        count: MATCH_COUNT.search,
      });
      return {
        results: results.map(({ id, book, chapter, verse, text }) => ({
          id,
          book,
          chapter,
          verse,
          text,
        })),
        mode: embedding ? "meaning" : "keyword",
        fallback,
      };
    },
  ),
);

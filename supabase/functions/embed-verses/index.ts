import { aiConfig, embed } from "../_shared/ai-provider.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { userClient } from "../_shared/supabase.ts";

const EMBED_BATCH_DEFAULT = 100;
const EMBED_BATCH_MAX = 200;
const EMBED_BATCH_TIMEOUT_MS = 60_000;

const Input = z
  .object({
    batchSize: z.number().int().min(1).max(EMBED_BATCH_MAX).default(EMBED_BATCH_DEFAULT),
    versionId: z.string().uuid().optional(),
  })
  .strict();

/** What is embedded for a verse: its reference and text. */
const embeddingInput = (v: { book: string; chapter: number; verse: number; text: string }) =>
  `${v.book} ${v.chapter}:${v.verse} — ${v.text}`;

// Admin job: embed the next batch of verses that have no embedding yet. Each call picks
// up where the last one stopped, so it is safe to re-run; drive it until `done`.
Deno.serve(
  defineFunction(
    { name: "embed-verses", access: "user", input: Input },
    async ({ user, input }) => {
      // The admin's own client: is_admin() checks the caller, and RLS lets admins write verses.
      const db = userClient(user.token);
      const { data: isAdmin, error: adminErr } = await db.rpc("is_admin");
      if (adminErr) throw new ApiError("internal", { cause: adminErr });
      if (isAdmin !== true) throw new ApiError("forbidden", { cause: new Error("Not an admin") });
      aiConfig();

      let pending = db
        .from("verses")
        .select("id, version_id, book, chapter, verse, text")
        .is("embedding", null)
        .order("id")
        .limit(input.batchSize);
      if (input.versionId) pending = pending.eq("version_id", input.versionId);
      const { data: rows, error } = await pending;
      if (error) throw new ApiError("internal", { cause: error });

      if (rows.length) {
        const vectors = await embed(rows.map(embeddingInput), {
          feature: "embed-verses",
          timeoutMs: EMBED_BATCH_TIMEOUT_MS,
        });
        const embeddedAt = new Date().toISOString();
        const { error: saveErr } = await db.from("verses").upsert(
          rows.map((row, i) => ({
            ...row,
            embedding: JSON.stringify(vectors[i]),
            embedded_at: embeddedAt,
          })),
          { onConflict: "id" },
        );
        if (saveErr) throw new ApiError("internal", { cause: saveErr });
      }

      let remainingQuery = db
        .from("verses")
        .select("id", { count: "exact", head: true })
        .is("embedding", null);
      if (input.versionId) remainingQuery = remainingQuery.eq("version_id", input.versionId);
      const { count: remaining, error: countErr } = await remainingQuery;
      if (countErr) throw new ApiError("internal", { cause: countErr });

      return { embedded: rows.length, remaining: remaining ?? 0, done: (remaining ?? 0) === 0 };
    },
  ),
);

import { isAiEnabled } from "./ai-profile.ts";
import { embeddingBlockedBy, type FallbackReason } from "./embedding-gate.ts";
import { embed, isAiConfigured } from "./ai-provider.ts";
import { consumeQuota } from "./ai-quota.ts";
import type { VerseRef } from "./bible-refs.ts";
import type { SupabaseClient } from "./deps.ts";
import { ApiError } from "./errors.ts";

/** The translation the study assistant and meaning search retrieve from. */
export const RETRIEVAL_VERSION = "WEB";

export const MATCH_COUNT = { ask: 12, search: 30, related: 8 } as const;
export const RELATED_RESULTS = 6;

export type VerseHit = {
  id: number;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  score: number;
};

export async function versionIdByAbbreviation(
  db: SupabaseClient,
  abbreviation = RETRIEVAL_VERSION,
): Promise<string> {
  const { data, error } = await db
    .from("bible_versions")
    .select("id")
    .eq("abbreviation", abbreviation)
    .maybeSingle();
  if (error || !data) {
    throw new ApiError("internal", { cause: error ?? new Error(`No ${abbreviation} version`) });
  }
  return data.id as string;
}

/**
 * Embed one text for retrieval. A provider failure is logged and gives null, so the
 * caller falls back to keyword matching.
 */
export async function embedForRetrieval(text: string, feature: string): Promise<number[] | null> {
  try {
    const [vector] = await embed([text], { feature });
    return vector;
  } catch (err) {
    const cause = err instanceof Error ? (err.cause ?? err.message) : err;
    console.warn(
      JSON.stringify({ fn: feature, msg: "embedding failed, keyword only", cause: String(cause) }),
    );
    return null;
  }
}

/**
 * Hybrid retrieval through `match_verses` (vector plus full text). `embedding` is a
 * vector or a pgvector literal as stored in `verses.embedding`; null means keyword only.
 */
export async function matchVerses(
  db: SupabaseClient,
  opts: { embedding: number[] | string | null; text: string; versionId: string; count: number },
): Promise<VerseHit[]> {
  const { data, error } = await db.rpc("match_verses", {
    query_embedding: Array.isArray(opts.embedding)
      ? JSON.stringify(opts.embedding)
      : opts.embedding,
    query_text: opts.text,
    p_version_id: opts.versionId,
    match_count: opts.count,
  });
  if (error) throw new ApiError("internal", { cause: error });
  return (data ?? []) as VerseHit[];
}

export function refsOf(verses: VerseRef[]): VerseRef[] {
  return verses.map((v) => ({ book: v.book, chapter: v.chapter, verse: v.verse }));
}

export type RetrievalMode = "meaning" | "keyword";
export type { FallbackReason };
/**
 * Embed `text` for a meaning search if the user has AI on, the provider is configured
 * and the user is within the daily embedding cap; otherwise null and the reason, for a
 * keyword search. Every per-user query embedding goes through here, so this is where
 * the user's AI setting is enforced for search.
 */
export async function meteredQueryEmbedding(
  db: SupabaseClient,
  userId: string,
  text: string,
  feature: string,
): Promise<{ embedding: number[] | null; fallback: FallbackReason }> {
  const blocked = embeddingBlockedBy({
    aiEnabled: await isAiEnabled(db, userId),
    configured: isAiConfigured(),
  });
  if (blocked) return { embedding: null, fallback: blocked };
  const quota = await consumeQuota(userId, "embed");
  if (!quota.allowed) return { embedding: null, fallback: "limit" };
  const embedding = await embedForRetrieval(text, feature);
  return { embedding, fallback: embedding ? null : "unavailable" };
}

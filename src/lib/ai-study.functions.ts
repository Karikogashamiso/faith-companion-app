import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider, embedTexts } from "./ai-gateway.server";

const DEFAULT_CHAT_MODEL = "google/gemini-3-flash-preview";
const EMBED_MODEL = "openai/text-embedding-3-small";

const PROVIDER_MODELS: Record<string, string> = {
  openai: "openai/gpt-5-mini",
  anthropic: "google/gemini-2.5-flash",
  api_bible: "google/gemini-3-flash-preview",
};

function modelForProvider(provider: string | null | undefined): string {
  return PROVIDER_MODELS[provider ?? ""] ?? DEFAULT_CHAT_MODEL;
}

type RetrievedVerse = {
  id: number;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  score: number;
};

// ---------------------------------------------------------------------------
// embedVerses — admin job. Embeds any verses that don't have embeddings yet.
// Call in batches; rate-limit-friendly.
// ---------------------------------------------------------------------------
const EmbedInput = z.object({
  batch_size: z.number().int().min(1).max(100).default(64),
});

export const embedVerses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => EmbedInput.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("Missing LOVABLE_API_KEY");

    // Admin gate. has_role execute is revoked from authenticated, so use the
    // self-scoped is_admin() (checks the caller via auth.uid()).
    const { data: isAdmin } = await supabase.rpc("is_admin" as any);
    if (!isAdmin) throw new Error("Forbidden: admin role required");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await supabaseAdmin
      .from("verses")
      .select("id, book, chapter, verse, text")
      .is("embedding", null)
      .limit(data.batch_size);
    if (error) throw error;
    if (!rows || rows.length === 0) return { embedded: 0, done: true };

    const inputs = rows.map((r) => `${r.book} ${r.chapter}:${r.verse} — ${r.text}`);
    const vectors = await embedTexts(apiKey, EMBED_MODEL, inputs);

    // Update one-by-one (Supabase JS doesn't bulk-update varied values cleanly).
    let n = 0;
    for (let i = 0; i < rows.length; i++) {
      const { error: upErr } = await supabaseAdmin
        .from("verses")
        .update({ embedding: vectors[i] as unknown as string, embedded_at: new Date().toISOString() })
        .eq("id", rows[i].id);
      if (!upErr) n++;
    }
    return { embedded: n, done: rows.length < data.batch_size };
  });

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
// flagAnswer — user-reported bad/misleading AI answer → review queue.
// ---------------------------------------------------------------------------
const FlagInput = z.object({
  question: z.string().min(1).max(500),
  answer: z.string().min(1).max(8000),
  reason: z.string().max(500).optional(),
  refs: z
    .array(
      z.object({
        book: z.string(),
        chapter: z.number(),
        verse: z.number(),
      }),
    )
    .optional(),
});

export const flagAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => FlagInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await (supabase as any).from("flagged_answers").insert({
      user_id: userId,
      question: data.question,
      answer: data.answer,
      reason: data.reason ?? null,
      refs: data.refs ?? [],
    });
    if (error) throw error;
    return { ok: true as const };
  });

// ---------------------------------------------------------------------------
// dailyDevotional — a personalized daily reflection on the user's verse of the
// day. Cached once per user per day. Grounded on the real verse text only.
// ---------------------------------------------------------------------------
export const dailyDevotional = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("profiles")
      .select("ai_enabled, tradition, default_version_id, ai_provider")
      .eq("id", userId)
      .maybeSingle();
    if (profile && !profile.ai_enabled) return { disabled: true as const };

    const today = new Date().toISOString().slice(0, 10);

    const { data: cached } = await (supabase as any)
      .from("daily_devotionals")
      .select("verse_ref, reflection, prayer")
      .eq("user_id", userId)
      .eq("devo_date", today)
      .maybeSingle();
    if (cached) return { disabled: false as const, ...(cached as any) };

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { disabled: true as const };

    // Cache miss → about to generate. Meter against the auxiliary daily
    // allowance (defense-in-depth; the per-day cache already bounds this to one
    // generation per user per day, companions unlimited).
    const { data: gate } = await supabase.rpc("consume_ai_generation" as any, {
      _limit: 30,
    });
    const allowance = Array.isArray(gate) ? gate[0] : gate;
    if (allowance && !(allowance as any).allowed) return { disabled: true as const };

    let versionId = profile?.default_version_id ?? null;
    if (!versionId) {
      const { data: v } = await supabase
        .from("bible_versions")
        .select("id")
        .eq("abbreviation", "WEB")
        .maybeSingle();
      versionId = v?.id ?? null;
    }
    if (!versionId) return { disabled: true as const };

    const { data: vot } = await supabase.rpc("verse_of_the_day", {
      p_version_id: versionId,
    });
    const verse = Array.isArray(vot) ? (vot[0] as RetrievedVerse | undefined) : undefined;
    if (!verse) return { disabled: true as const };
    const ref = `${verse.book} ${verse.chapter}:${verse.verse}`;
    const tradition = profile?.tradition ?? "unspecified";

    const gateway = createLovableAiGatewayProvider(apiKey);
    const system = `You write a brief daily devotional for a Christian app. You are given ONE already-verified verse. Reflect on THIS verse only — never quote or cite any other verse, and never invent verse text. Be warm, pastoral, and concrete. Honor the reader's tradition where relevant. Output EXACTLY two labeled sections and nothing else:
REFLECTION: <50-70 words, second person>
PRAYER: <one or two sentences, first person>`;
    const prompt = `Verse (${ref}, for a ${tradition} reader): "${verse.text}"`;

    const devoModel = modelForProvider((profile as any)?.ai_provider);
    let raw = "";
    try {
      const r = await generateText({ model: gateway(devoModel), system, prompt });
      raw = r.text;
    } catch {
      return { disabled: true as const };
    }

    const reflection = (
      raw.match(/REFLECTION:\s*([\s\S]*?)(?:\n\s*PRAYER:|$)/i)?.[1] ?? ""
    ).trim();
    const prayer = (raw.match(/PRAYER:\s*([\s\S]*)$/i)?.[1] ?? "").trim();
    if (!reflection || !prayer) return { disabled: true as const };

    await (supabase as any).from("daily_devotionals").insert({
      user_id: userId,
      devo_date: today,
      verse_ref: ref,
      reflection,
      prayer,
    });

    return { disabled: false as const, verse_ref: ref, reflection, prayer };
  });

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

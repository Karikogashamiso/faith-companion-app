import { MAX_OUTPUT_TOKENS } from "../_shared/ai-limits.ts";
import { requireAiEnabled } from "../_shared/ai-profile.ts";
import { aiConfig, chat } from "../_shared/ai-provider.ts";
import { requireQuota } from "../_shared/ai-quota.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { versionIdByAbbreviation } from "../_shared/retrieval.ts";
import { userClient } from "../_shared/supabase.ts";
import { parseDevotional } from "./parse.ts";

const Input = z.object({}).strict();

const SYSTEM = `You write a brief daily devotional for a Christian app. You are given ONE already-verified verse. Reflect on THIS verse only — never quote or cite any other verse, and never invent verse text. Be warm, pastoral, and concrete. Honor the reader's tradition where relevant. Output EXACTLY two labeled sections and nothing else:
REFLECTION: <50-70 words, second person>
PRAYER: <one or two sentences, first person>`;

type Devotional = { verseRef: string; reflection: string; prayer: string };

// A personal reflection on the verse of the day, generated once per user per UTC day.
Deno.serve(
  defineFunction({ name: "daily-devotional", access: "user", input: Input }, async ({ user }) => {
    const db = userClient(user.token);
    const profile = await requireAiEnabled(db, user.id);
    const today = new Date().toISOString().slice(0, 10);

    const { data: cached, error: cacheErr } = await db
      .from("daily_devotionals")
      .select("verse_ref, reflection, prayer")
      .eq("user_id", user.id)
      .eq("devo_date", today)
      .maybeSingle();
    if (cacheErr) throw new ApiError("internal", { cause: cacheErr });
    if (cached) {
      return {
        verseRef: cached.verse_ref,
        reflection: cached.reflection,
        prayer: cached.prayer,
        cached: true,
      };
    }

    aiConfig();
    const versionId = profile.defaultVersionId ?? (await versionIdByAbbreviation(db));
    const { data: vot, error: votErr } = await db.rpc("verse_of_the_day", {
      p_version_id: versionId,
      p_date: today,
    });
    if (votErr) throw new ApiError("internal", { cause: votErr });
    const verse = (Array.isArray(vot) ? vot[0] : null) as {
      book: string;
      chapter: number;
      verse: number;
      text: string;
    } | null;
    if (!verse) throw new ApiError("not_found", { message: "No verse for today yet." });
    const verseRef = `${verse.book} ${verse.chapter}:${verse.verse}`;

    await requireQuota(user.id, "generate");
    const { text } = await chat({
      feature: "daily-devotional",
      maxTokens: MAX_OUTPUT_TOKENS.devotional,
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Verse (${verseRef}, for a ${profile.tradition} reader): "${verse.text}"`,
        },
      ],
    });
    const parsed = parseDevotional(text);
    if (!parsed) {
      throw new ApiError("ai_unavailable", { cause: new Error("Devotional output not in format") });
    }
    const devotional: Devotional = { verseRef, ...parsed };

    // RLS lets users write their own rows; a parallel first open keeps the earlier one.
    const { error: saveErr } = await db.from("daily_devotionals").upsert(
      {
        user_id: user.id,
        devo_date: today,
        verse_ref: verseRef,
        reflection: devotional.reflection,
        prayer: devotional.prayer,
      },
      { onConflict: "user_id,devo_date", ignoreDuplicates: true },
    );
    if (saveErr)
      console.error(
        JSON.stringify({ fn: "daily-devotional", msg: "cache write failed", cause: saveErr }),
      );

    return { ...devotional, cached: false };
  }),
);

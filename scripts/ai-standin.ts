/**
 * Local stand-in for the AI provider, for development and tests only. It answers
 * the two OpenAI-compatible endpoints the Edge Functions use, deterministically,
 * so the AI features can run end to end without a provider account.
 *
 *   bun scripts/ai-standin.ts            # http://127.0.0.1:4330/v1
 *
 * Point the functions at it in supabase/functions/.env.local:
 *   AI_BASE_URL=http://host.docker.internal:4330/v1
 *   AI_API_KEY=standin-key   AI_CHAT_MODEL=standin-chat   AI_EMBEDDING_MODEL=standin-embed
 *
 * - POST /v1/embeddings: 1536-dimension vectors from hashed words, the same for the
 *   same text, so texts sharing words come out close.
 * - POST /v1/chat/completions: a fixed-format answer that echoes what it was given
 *   (the question, earlier turns, the first candidate verse) and adds one reference
 *   that was not given, so the reference guardrail has something to remove.
 *   Requests without an output token cap, or with a `reasoning_effort` outside the
 *   OpenAI list, are refused with 400.
 *   A last user message containing "standin-fail" gets a 500, "standin-busy" a 429,
 *   "standin-slow" an answer after 40 s, "standin-empty" no text with
 *   finish_reason "length" (a reasoning model that used up the cap).
 * - GET /__stats: request counters; POST /__reset clears them.
 *
 * Not part of the app bundle or the deployed functions.
 */

import { REASONING_EFFORTS } from "../supabase/functions/_shared/ai-provider.ts";

const PORT = Number(process.env.STANDIN_PORT ?? 4330);
const API_KEY = process.env.STANDIN_API_KEY ?? "standin-key";
const DIMENSIONS = 1536;
const SLOW_MS = 40_000;

const stats = {
  chat: 0,
  embeddings: 0,
  embeddedInputs: 0,
  lastMaxTokens: null as number | null,
  lastReasoningEffort: null as string | null,
};

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function standinEmbedding(text: string): number[] {
  const v = new Array<number>(DIMENSIONS).fill(0);
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  for (const w of words) {
    if (w.length < 3) continue;
    const h = fnv1a(w);
    v[h % DIMENSIONS] += h & 0x80000000 ? -1 : 1;
  }
  const norm = Math.hypot(...v);
  if (norm === 0) {
    v[0] = 1;
    return v;
  }
  return v.map((x) => x / norm);
}

type Msg = { role: string; content: string };

function chatAnswer(messages: Msg[]): string {
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const turns = messages.filter((m) => m.role !== "system");
  const last = turns[turns.length - 1]?.content ?? "";
  const firstRef = /\[([1-3]?\s?[A-Za-z ]+ \d+:\d+)\]/.exec(system)?.[1] ?? null;

  if (system.includes("REFLECTION:")) {
    return `REFLECTION: Stand-in reflection on ${last.slice(0, 80)}. You are seen and held today.\nPRAYER: Lord, help me rest in this word today. Amen.`;
  }
  if (system.includes("CHAPTER (")) {
    return `Stand-in summary of this chapter.${firstRef ? ` It opens at ${firstRef}.` : ""} Compare Revelation 22:21. Takeaway: read it slowly.`;
  }
  const earlier = turns.slice(0, -1);
  const earlierUser = earlier.filter((m) => m.role === "user").map((m) => m.content);
  const earlierAssistant = earlier.filter((m) => m.role === "assistant").length;
  return [
    `Stand-in answer to: ${last}`,
    `Earlier questions seen: [${earlierUser.join(" | ")}] (${earlierAssistant} earlier answers).`,
    firstRef ? `See ${firstRef}.` : "No candidate verses were given.",
    "Compare Revelation 22:21.",
  ].join("\n\n");
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/__stats") return json(stats);
    if (url.pathname === "/__reset") {
      Object.assign(stats, {
        chat: 0,
        embeddings: 0,
        embeddedInputs: 0,
        lastMaxTokens: null,
        lastReasoningEffort: null,
      });
      return json({ ok: true });
    }
    if (req.headers.get("authorization") !== `Bearer ${API_KEY}`) {
      return json({ error: { message: "stand-in: bad key" } }, 401);
    }
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return json({ error: { message: "stand-in: bad json" } }, 400);

    if (req.method === "POST" && url.pathname === "/v1/embeddings") {
      const input = Array.isArray(body.input) ? (body.input as string[]) : [String(body.input)];
      stats.embeddings++;
      stats.embeddedInputs += input.length;
      console.log(`embeddings model=${body.model} inputs=${input.length}`);
      return json({
        object: "list",
        model: body.model,
        data: input.map((t, index) => ({
          object: "embedding",
          index,
          embedding: standinEmbedding(t),
        })),
        usage: {
          prompt_tokens: input.join(" ").length / 4,
          total_tokens: input.join(" ").length / 4,
        },
      });
    }

    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const cap = Number(body.max_tokens ?? body.max_completion_tokens);
      if (!Number.isFinite(cap) || cap <= 0) {
        return json({ error: { message: "stand-in: no output token cap" } }, 400);
      }
      const effort = body.reasoning_effort;
      if (effort !== undefined && !(REASONING_EFFORTS as readonly unknown[]).includes(effort)) {
        return json({ error: { message: "stand-in: invalid reasoning_effort" } }, 400);
      }
      stats.chat++;
      stats.lastMaxTokens = cap;
      stats.lastReasoningEffort = typeof effort === "string" ? effort : null;
      const messages = (body.messages ?? []) as Msg[];
      const last = messages[messages.length - 1]?.content ?? "";
      console.log(
        `chat model=${body.model} messages=${messages.length} cap=${cap} effort=${effort ?? "-"}`,
      );
      if (last.includes("standin-fail")) {
        return json({ error: { message: "upstream exploded; key sk-standin-secret-detail" } }, 500);
      }
      if (last.includes("standin-busy")) return json({ error: { message: "slow down" } }, 429);
      if (last.includes("standin-slow")) await Bun.sleep(SLOW_MS);
      if (last.includes("standin-empty")) {
        return json({
          id: `standin-${stats.chat}`,
          object: "chat.completion",
          model: body.model,
          choices: [
            { index: 0, message: { role: "assistant", content: "" }, finish_reason: "length" },
          ],
          usage: {
            prompt_tokens: 100,
            completion_tokens: cap,
            total_tokens: 100 + cap,
            completion_tokens_details: { reasoning_tokens: cap },
          },
        });
      }
      const text = chatAnswer(messages);
      return json({
        id: `standin-${stats.chat}`,
        object: "chat.completion",
        model: body.model,
        choices: [
          { index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" },
        ],
        usage: {
          prompt_tokens: 100,
          completion_tokens: Math.ceil(text.length / 4),
          total_tokens: 0,
          completion_tokens_details: { reasoning_tokens: 0 },
        },
      });
    }
    return json({ error: { message: "stand-in: not found" } }, 404);
  },
});

console.log(`AI stand-in listening on http://${server.hostname}:${server.port}/v1`);

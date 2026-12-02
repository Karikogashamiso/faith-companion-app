import { ApiError } from "./errors.ts";

// The model provider: one OpenAI-compatible HTTP API, chosen by secrets only.
// Calls are non-streaming; every call has a timeout and every chat call an
// output token cap.

/** Dimension of `verses.embedding`; the embedding model must produce exactly this. */
export const EMBEDDING_DIMENSIONS = 1536;

export const CHAT_TIMEOUT_MS = 30_000;
export const EMBED_TIMEOUT_MS = 10_000;

const PROVIDER_LOG_BODY_CHARS = 500;

/** `reasoning_effort` values in OpenAI's Chat Completions reference; models accept a subset. */
export const REASONING_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export type AiConfig = {
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  embeddingModel: string;
  /** Request field for the output cap: `max_tokens` or `max_completion_tokens`. */
  tokenLimitField: "max_tokens" | "max_completion_tokens";
  /** Sent as `reasoning_effort` on chat calls when set; never sent when null. */
  reasoningEffort: ReasoningEffort | null;
};

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult = { text: string; model: string; finishReason: string | null };

const REQUIRED = ["AI_BASE_URL", "AI_API_KEY", "AI_CHAT_MODEL", "AI_EMBEDDING_MODEL"] as const;

/** Read the provider settings from `env`; invalid optional values count as missing. */
export function readAiConfig(
  env: (name: string) => string | undefined = (name) => Deno.env.get(name),
): AiConfig | { missing: string[] } {
  const get = (name: string) => env(name)?.trim() ?? "";
  const missing = REQUIRED.filter((name) => !get(name));
  if (missing.length) return { missing };
  const field = get("AI_TOKEN_LIMIT_FIELD") || "max_tokens";
  if (field !== "max_tokens" && field !== "max_completion_tokens") {
    return { missing: ["AI_TOKEN_LIMIT_FIELD (invalid value)"] };
  }
  const effort = get("AI_REASONING_EFFORT");
  if (effort && !(REASONING_EFFORTS as readonly string[]).includes(effort)) {
    return { missing: ["AI_REASONING_EFFORT (invalid value)"] };
  }
  return {
    baseUrl: get("AI_BASE_URL").replace(/\/+$/, ""),
    apiKey: get("AI_API_KEY"),
    chatModel: get("AI_CHAT_MODEL"),
    embeddingModel: get("AI_EMBEDDING_MODEL"),
    tokenLimitField: field,
    reasoningEffort: (effort || null) as ReasoningEffort | null,
  };
}

/** The provider settings, or `ai_unavailable` when any required secret is missing. */
export function aiConfig(): AiConfig {
  const config = readAiConfig();
  if ("missing" in config) {
    throw new ApiError("ai_unavailable", {
      cause: new Error(`AI provider not configured: ${config.missing.join(", ")}`),
    });
  }
  return config;
}

export function isAiConfigured(): boolean {
  return !("missing" in readAiConfig());
}

function unavailable(cause: unknown, status?: number): ApiError {
  return new ApiError("ai_unavailable", {
    message:
      status === 429
        ? "The AI service is busy right now. Please try again in a moment."
        : undefined,
    cause,
  });
}

async function post(config: AiConfig, path: string, body: unknown, timeoutMs: number) {
  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw unavailable(err);
  }
  if (!res.ok) {
    const text = await res.text().catch((err) => `unreadable body: ${err}`);
    throw unavailable(
      new Error(`Provider ${path} ${res.status}: ${text.slice(0, PROVIDER_LOG_BODY_CHARS)}`),
      res.status,
    );
  }
  try {
    return await res.json();
  } catch (err) {
    throw unavailable(err);
  }
}

export type ChatUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  /** Hidden reasoning tokens, counted inside `completionTokens`. */
  reasoningTokens: number | null;
};

/** Token counts from a chat completion response; null when the provider did not report one. */
export function parseChatUsage(json: unknown): ChatUsage {
  const usage = (
    json as {
      usage?: {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        completion_tokens_details?: { reasoning_tokens?: unknown } | null;
      } | null;
    }
  )?.usage;
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    promptTokens: count(usage?.prompt_tokens),
    completionTokens: count(usage?.completion_tokens),
    reasoningTokens: count(usage?.completion_tokens_details?.reasoning_tokens),
  };
}

/** Pull the answer out of a chat completion response. */
export function parseChatResponse(json: unknown): Omit<ChatResult, "model"> {
  const choice = (
    json as { choices?: { message?: { content?: unknown }; finish_reason?: unknown }[] }
  )?.choices?.[0];
  const text = choice?.message?.content;
  const finish = choice?.finish_reason;
  if (typeof text !== "string" || !text.trim()) {
    if (finish === "length") {
      const { completionTokens, reasoningTokens } = parseChatUsage(json);
      throw unavailable(
        new Error(
          "Provider chat response has no text: the output token cap was used up before any " +
            `answer (finish_reason length, completionTokens ${completionTokens}, ` +
            `reasoningTokens ${reasoningTokens})`,
        ),
      );
    }
    throw unavailable(new Error("Provider chat response has no text"));
  }
  return { text, finishReason: typeof finish === "string" ? finish : null };
}

/** Pull the vectors out of an embeddings response, in input order, checking count and size. */
export function parseEmbeddingResponse(json: unknown, expected: number): number[][] {
  const data = (json as { data?: { index?: unknown; embedding?: unknown }[] })?.data;
  if (!Array.isArray(data) || data.length !== expected) {
    throw unavailable(
      new Error(`Provider returned ${data?.length ?? "no"} embeddings, expected ${expected}`),
    );
  }
  const ordered = [...data].sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  return ordered.map((item) => {
    const v = item.embedding;
    if (
      !Array.isArray(v) ||
      v.length !== EMBEDDING_DIMENSIONS ||
      !v.every((x) => typeof x === "number" && Number.isFinite(x))
    ) {
      throw unavailable(
        new Error(`Provider embedding has ${Array.isArray(v) ? v.length : "no"} dimensions`),
      );
    }
    return v as number[];
  });
}

/** The chat completion request body; `reasoning_effort` only when configured. */
export function chatRequestBody(
  config: AiConfig,
  opts: { messages: ChatMessage[]; maxTokens: number },
): Record<string, unknown> {
  return {
    model: config.chatModel,
    messages: opts.messages,
    [config.tokenLimitField]: opts.maxTokens,
    ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
    stream: false,
  };
}

/** One chat completion. `maxTokens` caps the output. */
export async function chat(opts: {
  messages: ChatMessage[];
  maxTokens: number;
  feature: string;
  timeoutMs?: number;
}): Promise<ChatResult> {
  const config = aiConfig();
  const json = await post(
    config,
    "/chat/completions",
    chatRequestBody(config, opts),
    opts.timeoutMs ?? CHAT_TIMEOUT_MS,
  );
  const result = parseChatResponse(json);
  console.log(
    JSON.stringify({
      ai: "chat",
      feature: opts.feature,
      model: config.chatModel,
      ...parseChatUsage(json),
      finishReason: result.finishReason,
    }),
  );
  return { ...result, model: config.chatModel };
}

/** Embed texts with the configured embedding model; one vector per text, in order. */
export async function embed(
  texts: string[],
  opts: { feature: string; timeoutMs?: number },
): Promise<number[][]> {
  const config = aiConfig();
  const json = await post(
    config,
    "/embeddings",
    { model: config.embeddingModel, input: texts },
    opts.timeoutMs ?? EMBED_TIMEOUT_MS,
  );
  const vectors = parseEmbeddingResponse(json, texts.length);
  const usage = (json as { usage?: Record<string, unknown> }).usage ?? {};
  console.log(
    JSON.stringify({
      ai: "embed",
      feature: opts.feature,
      model: config.embeddingModel,
      inputs: texts.length,
      promptTokens: usage.prompt_tokens ?? null,
    }),
  );
  return vectors;
}

import { describe, expect, it } from "bun:test";
import {
  chatRequestBody,
  EMBEDDING_DIMENSIONS,
  parseChatResponse,
  parseChatUsage,
  parseEmbeddingResponse,
  readAiConfig,
  REASONING_EFFORTS,
} from "../supabase/functions/_shared/ai-provider.ts";
import { historyMessages } from "../supabase/functions/ask-study/history.ts";
import { parseDevotional } from "../supabase/functions/daily-devotional/parse.ts";

describe("parseChatResponse", () => {
  it("returns the first choice's text and finish reason", () => {
    const res = parseChatResponse({
      choices: [{ message: { content: "Peace." }, finish_reason: "length" }],
    });
    expect(res).toEqual({ text: "Peace.", finishReason: "length" });
  });

  it("refuses a response without text as ai_unavailable", () => {
    for (const bad of [{}, { choices: [] }, { choices: [{ message: { content: " " } }] }, null]) {
      expect(() => parseChatResponse(bad)).toThrow(
        expect.objectContaining({ code: "ai_unavailable" }),
      );
    }
  });

  it("names a used-up output cap as the cause when there is no text", () => {
    const run = () =>
      parseChatResponse({
        choices: [{ message: { content: "" }, finish_reason: "length" }],
        usage: { completion_tokens: 900, completion_tokens_details: { reasoning_tokens: 900 } },
      });
    expect(run).toThrow(expect.objectContaining({ code: "ai_unavailable" }));
    let cause: unknown;
    try {
      run();
    } catch (err) {
      cause = (err as Error).cause;
    }
    expect(String(cause)).toContain("output token cap was used up");
    expect(String(cause)).toContain("reasoningTokens 900");
  });

  it("keeps the plain cause when there is no text for another reason", () => {
    let cause: unknown;
    try {
      parseChatResponse({ choices: [{ message: { content: null }, finish_reason: "stop" }] });
    } catch (err) {
      cause = (err as Error).cause;
    }
    expect(String(cause)).toBe("Error: Provider chat response has no text");
  });
});

describe("parseChatUsage", () => {
  it("reads prompt, completion and reasoning tokens", () => {
    expect(
      parseChatUsage({
        usage: {
          prompt_tokens: 120,
          completion_tokens: 400,
          completion_tokens_details: { reasoning_tokens: 256 },
        },
      }),
    ).toEqual({ promptTokens: 120, completionTokens: 400, reasoningTokens: 256 });
  });

  it("gives null for counts the provider did not report", () => {
    expect(parseChatUsage({ usage: { prompt_tokens: 10, completion_tokens: 5 } })).toEqual({
      promptTokens: 10,
      completionTokens: 5,
      reasoningTokens: null,
    });
    for (const json of [
      {},
      { usage: null },
      null,
      { usage: { completion_tokens_details: null } },
    ]) {
      expect(parseChatUsage(json)).toEqual({
        promptTokens: null,
        completionTokens: null,
        reasoningTokens: null,
      });
    }
  });
});

describe("readAiConfig and chatRequestBody", () => {
  const required: Record<string, string> = {
    AI_BASE_URL: "https://api.example.test/v1/",
    AI_API_KEY: "key",
    AI_CHAT_MODEL: "chat-model",
    AI_EMBEDDING_MODEL: "embed-model",
  };
  const config = (extra: Record<string, string> = {}) =>
    readAiConfig((name) => ({ ...required, ...extra })[name]);
  const body = (extra: Record<string, string> = {}) => {
    const c = config(extra);
    if ("missing" in c) throw new Error(`unexpected: ${c.missing.join(", ")}`);
    return chatRequestBody(c, { messages: [{ role: "user", content: "Hi" }], maxTokens: 300 });
  };

  it("sends no reasoning_effort when the setting is unset or empty", () => {
    for (const extra of [{}, { AI_REASONING_EFFORT: "" }, { AI_REASONING_EFFORT: "  " }]) {
      expect(body(extra)).toEqual({
        model: "chat-model",
        messages: [{ role: "user", content: "Hi" }],
        max_tokens: 300,
        stream: false,
      });
    }
  });

  it("sends the configured reasoning_effort next to the output cap", () => {
    expect(
      body({ AI_REASONING_EFFORT: "minimal", AI_TOKEN_LIMIT_FIELD: "max_completion_tokens" }),
    ).toEqual({
      model: "chat-model",
      messages: [{ role: "user", content: "Hi" }],
      max_completion_tokens: 300,
      reasoning_effort: "minimal",
      stream: false,
    });
    for (const effort of REASONING_EFFORTS) {
      expect(body({ AI_REASONING_EFFORT: effort }).reasoning_effort).toBe(effort);
    }
  });

  it("treats an invalid reasoning effort as not configured", () => {
    for (const bad of ["Minimal", "lowest", "0"]) {
      expect(config({ AI_REASONING_EFFORT: bad })).toEqual({
        missing: ["AI_REASONING_EFFORT (invalid value)"],
      });
    }
  });

  it("still requires the four provider values", () => {
    expect(readAiConfig(() => undefined)).toEqual({
      missing: ["AI_BASE_URL", "AI_API_KEY", "AI_CHAT_MODEL", "AI_EMBEDDING_MODEL"],
    });
  });
});

describe("parseEmbeddingResponse", () => {
  const vec = (x: number) => new Array(EMBEDDING_DIMENSIONS).fill(x);

  it("returns vectors in input order", () => {
    const res = parseEmbeddingResponse(
      {
        data: [
          { index: 1, embedding: vec(2) },
          { index: 0, embedding: vec(1) },
        ],
      },
      2,
    );
    expect(res.map((v) => v[0])).toEqual([1, 2]);
  });

  it("refuses a wrong count or dimension", () => {
    expect(() => parseEmbeddingResponse({ data: [{ index: 0, embedding: vec(1) }] }, 2)).toThrow(
      expect.objectContaining({ code: "ai_unavailable" }),
    );
    expect(() => parseEmbeddingResponse({ data: [{ index: 0, embedding: [1, 2, 3] }] }, 1)).toThrow(
      expect.objectContaining({ code: "ai_unavailable" }),
    );
  });
});

describe("historyMessages", () => {
  it("turns log rows into alternating user and assistant turns, oldest first", () => {
    const msgs = historyMessages(
      [
        { question: "q1", answer: "a1" },
        { question: "q2", answer: "a2" },
      ],
      100,
    );
    expect(msgs).toEqual([
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "q2" },
      { role: "assistant", content: "a2" },
    ]);
  });

  it("clips long messages", () => {
    const [, answer] = historyMessages([{ question: "q", answer: "x".repeat(50) }], 10);
    expect(answer.content).toBe(`${"x".repeat(10)}…`);
  });
});

describe("parseDevotional", () => {
  it("splits reflection and prayer", () => {
    expect(parseDevotional("REFLECTION: You are held.\nPRAYER: Hold me, Lord.")).toEqual({
      reflection: "You are held.",
      prayer: "Hold me, Lord.",
    });
  });

  it("returns null when a part is missing", () => {
    expect(parseDevotional("REFLECTION: only this")).toBeNull();
    expect(parseDevotional("Some free text")).toBeNull();
  });
});

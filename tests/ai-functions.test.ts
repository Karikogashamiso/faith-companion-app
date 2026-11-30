import { describe, expect, it } from "bun:test";
import {
  EMBEDDING_DIMENSIONS,
  parseChatResponse,
  parseEmbeddingResponse,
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

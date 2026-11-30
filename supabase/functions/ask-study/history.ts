import type { ChatMessage } from "../_shared/ai-provider.ts";

export type HistoryRow = { question: string; answer: string };

/**
 * Earlier turns of a conversation, oldest first, as chat messages. Rows come from
 * the server's own log, never from the client; each message is clipped.
 */
export function historyMessages(rows: HistoryRow[], maxChars: number): ChatMessage[] {
  const clip = (s: string) => (s.length > maxChars ? `${s.slice(0, maxChars)}…` : s);
  return rows.flatMap((row) => [
    { role: "user" as const, content: clip(row.question) },
    { role: "assistant" as const, content: clip(row.answer) },
  ]);
}

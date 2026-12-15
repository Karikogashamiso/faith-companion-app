import type { Database } from "@/integrations/supabase/types";
import { apiErrorMessage } from "./api-error";

export type ReportableKind = Database["public"]["Enums"]["reportable_kind"];
export type ReportReason = Database["public"]["Enums"]["report_reason"];
export type ReportResolution = Database["public"]["Enums"]["report_resolution"];

/** The reasons a user can pick, in the order the report sheet shows them. */
export const REPORT_REASONS: ReadonlyArray<{ value: ReportReason; label: string }> = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "sexual_or_violent", label: "Sexual or violent content" },
  { value: "other", label: "Something else" },
];

/** Same limit as the server's check in report_content. */
export const REPORT_NOTE_MAX_LENGTH = 300;

/** Same limit as the server's check in post_global_prayer. */
export const WALL_POST_MAX_LENGTH = 600;

export const KIND_LABELS: Record<ReportableKind, string> = {
  wall_post: "Prayer Wall post",
  group_request: "Group prayer request",
  group_response: "Group response",
};

export function reasonLabel(reason: string): string {
  return REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason;
}

/** The note as the server stores it: trimmed, empty becomes null. */
export function cleanReportNote(note: string): string | null {
  const trimmed = note.trim();
  return trimmed === "" ? null : trimmed;
}

export function isReportNoteTooLong(note: string): boolean {
  return note.trim().length > REPORT_NOTE_MAX_LENGTH;
}

/** "Spam ×2 · Something else": the reasons of an item's reports, most frequent first. */
export function summarizeReasons(reasons: ReadonlyArray<string>): string {
  const counts = new Map<string, number>();
  for (const r of reasons) counts.set(r, (counts.get(r) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => (n > 1 ? `${reasonLabel(reason)} ×${n}` : reasonLabel(reason)))
    .join(" · ");
}

/** The item was deleted, removed or hidden before this decision reached the server. */
export function isItemGone(error: { message?: string } | null | undefined): boolean {
  return (error?.message ?? "").includes("not_found");
}

/** A plain message for an error from report_content, block_author or unblock. */
export function moderationErrorMessage(error: { message?: string } | null | undefined): string {
  const msg = error?.message ?? "";
  if (msg.includes("own_content")) return "That's your own post.";
  if (isItemGone(error)) return "This is no longer available.";
  if (msg.includes("invalid_note"))
    return `Please keep the note under ${REPORT_NOTE_MAX_LENGTH} characters.`;
  if (msg.includes("invalid_body"))
    return `Please write something, up to ${WALL_POST_MAX_LENGTH} characters.`;
  return apiErrorMessage(error);
}

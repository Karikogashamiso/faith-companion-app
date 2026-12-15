/** Error codes the Edge Functions return (supabase/functions/_shared/errors.ts) plus client-side ones. */
export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "origin_not_allowed"
  | "invalid_input"
  | "payload_too_large"
  | "method_not_allowed"
  | "not_found"
  | "rate_limited"
  | "internal"
  | "ai_unavailable"
  | "ai_limit_reached"
  | "ai_disabled"
  | "network";

const FALLBACK_MESSAGES: Record<ApiErrorCode, string> = {
  unauthorized: "Please sign in again.",
  forbidden: "You don't have access to this.",
  origin_not_allowed: "This app is not allowed to call this service.",
  invalid_input: "The request was not valid.",
  payload_too_large: "The request is too large.",
  method_not_allowed: "This method is not supported.",
  not_found: "Not found.",
  rate_limited: "Too many requests. Please try again later.",
  internal: "Something went wrong. Please try again.",
  ai_unavailable: "AI features aren't available right now. Please try again later.",
  ai_limit_reached: "You've reached today's limit for AI features. It resets tomorrow.",
  ai_disabled: "AI features are turned off in your settings.",
  network: "Couldn't reach the server. Check your connection and try again.",
};

/** Expected refusals of the AI features: the message is the whole story, nothing to log. */
export const QUIET_AI_ERRORS: ReadonlySet<ApiErrorCode> = new Set([
  "ai_limit_reached",
  "ai_unavailable",
  "ai_disabled",
]);

/** An error from an Edge Function call; `message` is safe to show in the UI. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly requestId?: string;

  constructor(code: ApiErrorCode, status: number, message?: string, requestId?: string) {
    super(message || FALLBACK_MESSAGES[code]);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

function isKnownCode(code: unknown): code is ApiErrorCode {
  return typeof code === "string" && code in FALLBACK_MESSAGES;
}

/** Build an ApiError from a function's error response body (`{ error: { code, message, requestId } }`). */
export function apiErrorFromBody(status: number, body: unknown): ApiError {
  const err =
    body && typeof body === "object" && "error" in body
      ? (body as { error: unknown }).error
      : undefined;
  if (err && typeof err === "object") {
    const { code, message, requestId } = err as Record<string, unknown>;
    if (isKnownCode(code)) {
      return new ApiError(
        code,
        status,
        typeof message === "string" ? message : undefined,
        typeof requestId === "string" ? requestId : undefined,
      );
    }
  }
  // Not our error shape (gateway, proxy): never show its text.
  if (status === 401) return new ApiError("unauthorized", status);
  if (status === 429) return new ApiError("rate_limited", status);
  return new ApiError("internal", status);
}

// Chrome, Safari and Firefox each word a request that got no answer differently.
const NO_ANSWER =
  /failed to fetch|\bload failed|networkerror|network connection|offline|timed out/i;

/** Text to show for any error: of an Edge Function, the database, the storage or the device. */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  const { name = "", message = "" } = (err ?? {}) as { name?: string; message?: string };
  if (NO_ANSWER.test(message)) return FALLBACK_MESSAGES.network;
  if (/not.authenticated|jwt expired/i.test(message)) return FALLBACK_MESSAGES.unauthorized;
  if (name === "QuotaExceededError") return "There isn't enough free space on this device.";
  if (/exceeded the maximum allowed size/i.test(message)) return "This file is too large.";
  return FALLBACK_MESSAGES.internal;
}

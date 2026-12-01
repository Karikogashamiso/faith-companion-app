// Stable error codes returned to clients. The client maps these to UI text; never
// rename a code once a released app depends on it.
export const ERROR_CODES = {
  unauthorized: { status: 401, message: "Please sign in again." },
  forbidden: { status: 403, message: "You don't have access to this." },
  origin_not_allowed: { status: 403, message: "This app is not allowed to call this service." },
  invalid_input: { status: 400, message: "The request was not valid." },
  payload_too_large: { status: 413, message: "The request is too large." },
  method_not_allowed: { status: 405, message: "This method is not supported." },
  not_found: { status: 404, message: "Not found." },
  rate_limited: { status: 429, message: "Too many requests. Please try again later." },
  internal: { status: 500, message: "Something went wrong. Please try again." },
  ai_unavailable: {
    status: 503,
    message: "AI features aren't available right now. Please try again later.",
  },
  ai_limit_reached: {
    status: 429,
    message: "You've reached today's limit for AI features. It resets tomorrow.",
  },
  ai_disabled: { status: 403, message: "AI features are turned off in your settings." },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/**
 * An error that is safe to show to the client. `message` overrides the default
 * text for the code and must never contain database, provider or env details;
 * `cause` is logged on the server only.
 */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, options: { message?: string; cause?: unknown } = {}) {
    super(options.message ?? ERROR_CODES[code].message, { cause: options.cause });
    this.name = "ApiError";
    this.code = code;
    this.status = ERROR_CODES[code].status;
  }
}

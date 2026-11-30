import { ApiError } from "./errors.ts";

export type ErrorBody = { error: { code: string; message: string; requestId: string } };

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

/**
 * The one way a function reports a failure. The real error is logged here with a
 * request id; the client gets only the stable code, the safe message and that id.
 */
export function errorResponse(
  fn: string,
  err: unknown,
  requestId: string,
  headers: HeadersInit = {},
): Response {
  const apiError = err instanceof ApiError ? err : new ApiError("internal", { cause: err });
  const cause = apiError.cause ?? (err instanceof ApiError ? undefined : err);
  const log = {
    fn,
    requestId,
    code: apiError.code,
    status: apiError.status,
    cause: describe(cause),
  };
  if (apiError.status >= 500) console.error(JSON.stringify(log));
  else console.warn(JSON.stringify(log));

  const body: ErrorBody = {
    error: { code: apiError.code, message: apiError.message, requestId },
  };
  return json(body, apiError.status, headers);
}

function describe(cause: unknown): unknown {
  if (cause === undefined) return undefined;
  if (cause instanceof Error) {
    return { name: cause.name, message: cause.message, stack: cause.stack };
  }
  if (typeof cause === "object") return cause;
  return String(cause);
}

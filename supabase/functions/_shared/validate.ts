import { z } from "./deps.ts";
import { ApiError } from "./errors.ts";

export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

/** The raw request body as text, or `payload_too_large` past `maxBytes`. */
export async function readBodyText(
  req: Request,
  maxBytes = DEFAULT_MAX_BODY_BYTES,
): Promise<string> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new ApiError("payload_too_large");
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new ApiError("payload_too_large");
  }
  return text;
}

/**
 * Parse the request input against `schema`. POST reads a JSON body (an empty body
 * counts as `{}`), GET reads the query string. Zod issues are logged, not returned.
 */
export async function parseInput<S extends z.ZodTypeAny>(
  req: Request,
  schema: S,
  maxBytes = DEFAULT_MAX_BODY_BYTES,
): Promise<z.infer<S>> {
  let raw: unknown;
  if (req.method === "GET") {
    raw = Object.fromEntries(new URL(req.url).searchParams);
  } else {
    const text = await readBodyText(req, maxBytes);
    try {
      raw = text.trim() === "" ? {} : JSON.parse(text);
    } catch (err) {
      throw new ApiError("invalid_input", { cause: err });
    }
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError("invalid_input", { cause: parsed.error.issues });
  return parsed.data;
}

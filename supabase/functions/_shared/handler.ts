import { type AuthUser, requireUser } from "./auth.ts";
import { corsHeaders, isOriginAllowed } from "./cors.ts";
import type { z } from "./deps.ts";
import { ApiError } from "./errors.ts";
import { errorResponse, json } from "./http.ts";
import { parseInput } from "./validate.ts";

type Method = "GET" | "POST";
type Access = "user" | "public";

export type FunctionContext<S extends z.ZodTypeAny, A extends Access> = {
  req: Request;
  requestId: string;
  input: z.infer<S>;
  user: A extends "user" ? AuthUser : null;
};

export type FunctionConfig<S extends z.ZodTypeAny, A extends Access> = {
  /** Function name, used in logs. */
  name: string;
  /** "user": a verified signed-in user is required. "public": no sign-in. */
  access: A;
  /** Zod schema for the input; use `.strict()` so unknown fields are refused. */
  input: S;
  methods?: readonly Method[];
  maxBodyBytes?: number;
};

/**
 * Wrap a JSON function: CORS and preflight, origin and method checks, the auth
 * check, input validation, and one error path. The handler returns a JSON value.
 */
export function defineFunction<S extends z.ZodTypeAny, A extends Access>(
  config: FunctionConfig<S, A>,
  handler: (ctx: FunctionContext<S, A>) => Promise<unknown>,
): (req: Request) => Promise<Response> {
  const methods = config.methods ?? ["POST"];

  return async (req) => {
    const requestId = crypto.randomUUID();
    const origin = req.headers.get("origin");
    const originAllowed = isOriginAllowed(origin);
    const cors = originAllowed ? corsHeaders(origin, methods) : {};

    try {
      if (!originAllowed) {
        throw new ApiError("origin_not_allowed", { cause: new Error(`Origin ${origin}`) });
      }
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (!methods.includes(req.method as Method)) {
        throw new ApiError("method_not_allowed", { cause: new Error(`Method ${req.method}`) });
      }

      const user = config.access === "user" ? await requireUser(req) : null;
      const input = await parseInput(req, config.input, config.maxBodyBytes);
      const result = await handler({
        req,
        requestId,
        input,
        user: user as FunctionContext<S, A>["user"],
      });
      return json(result ?? { ok: true }, 200, cors);
    } catch (err) {
      return errorResponse(config.name, err, requestId, cors);
    }
  };
}

import { ApiError } from "./errors.ts";
import { createClient } from "./deps.ts";
import { requireEnv } from "./env.ts";

export type AuthUser = {
  id: string;
  email: string | null;
  /** The caller's raw access token, for `userClient(token)`. */
  token: string;
};

function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

/**
 * Verify the caller's access token and return the signed-in user. Rejects a
 * missing, expired or forged token and the bare anon key with `unauthorized`.
 */
export async function requireUser(req: Request): Promise<AuthUser> {
  const token = bearerToken(req);
  if (!token) throw new ApiError("unauthorized", { cause: new Error("No bearer token") });

  const auth = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;

  // getClaims checks the signature against the project's JWKS (or asks the auth
  // server for symmetric keys) and the expiry.
  const { data, error } = await auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims) throw new ApiError("unauthorized", { cause: error ?? "No claims" });
  if (claims.role !== "authenticated" || typeof claims.sub !== "string" || !claims.sub) {
    throw new ApiError("unauthorized", { cause: new Error(`Token role ${claims.role}`) });
  }

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    token,
  };
}

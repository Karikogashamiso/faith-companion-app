import { ApiError } from "./errors.ts";
import { createClient, isAuthRetryableFetchError } from "./deps.ts";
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

function decodeSegment(segment: string): unknown {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

/** Three base64url segments whose header and payload are JSON objects. */
function isWellFormedJwt(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return false;
  try {
    const [header, payload] = [decodeSegment(parts[0]), decodeSegment(parts[1])];
    return [header, payload].every((v) => v !== null && typeof v === "object" && !Array.isArray(v));
  } catch {
    return false;
  }
}

/**
 * Verify the caller's access token and return the signed-in user. Rejects a
 * missing, expired or forged token, the bare anon key, and the token of a deleted
 * account or a signed-out session with `unauthorized`.
 */
export async function requireUser(req: Request): Promise<AuthUser> {
  const token = bearerToken(req);
  if (!token) throw new ApiError("unauthorized", { cause: new Error("No bearer token") });

  const auth = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;

  if (!isWellFormedJwt(token)) {
    throw new ApiError("unauthorized", { cause: new Error("Malformed token") });
  }

  // getClaims checks the signature against the project's JWKS (or asks the auth
  // server for symmetric keys) and the expiry. Network and auth server failures
  // come back as a returned error; what it throws on a decodable token comes from
  // the token itself (unknown alg, key or signature that cannot be used).
  let result: Awaited<ReturnType<typeof auth.getClaims>>;
  try {
    result = await auth.getClaims(token);
  } catch (err) {
    throw new ApiError("unauthorized", { cause: err });
  }
  const { data, error } = result;
  if (error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500)) {
    throw new ApiError("internal", { cause: error });
  }
  const claims = data?.claims;
  if (error || !claims) throw new ApiError("unauthorized", { cause: error ?? "No claims" });
  if (claims.role !== "authenticated" || typeof claims.sub !== "string" || !claims.sub) {
    throw new ApiError("unauthorized", { cause: new Error(`Token role ${claims.role}`) });
  }

  // A valid signature outlives the account: ask the auth server whether the user
  // and the session still exist.
  const { data: current, error: userError } = await auth.getUser(token);
  if (userError && (isAuthRetryableFetchError(userError) || (userError.status ?? 0) >= 500)) {
    throw new ApiError("internal", { cause: userError });
  }
  if (userError || current.user?.id !== claims.sub) {
    throw new ApiError("unauthorized", { cause: userError ?? new Error("Token user mismatch") });
  }

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    token,
  };
}

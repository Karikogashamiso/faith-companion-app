// Sign in with Apple REST API: the app's one-time authorization code is exchanged for a
// refresh token, which is revoked when the account is deleted (Apple's requirement for
// apps that offer Sign in with Apple). Plain fetch and WebCrypto, so the same code runs
// in Deno and in the Bun tests.
//   Token validation: https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens
//   Token revocation: https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
//   Client secret:    https://developer.apple.com/documentation/accountorganizationaldatasharing/creating-a-client-secret

export const APPLE_DEFAULT_BASE_URL = "https://appleid.apple.com";

/** Apple answers in well under a second; a deletion must not wait long for it. */
export const APPLE_TIMEOUT_MS = 5_000;

/** Each call signs a fresh client secret; Apple allows up to six months. */
const CLIENT_SECRET_TTL_SECONDS = 300;

export type AppleConfig = {
  teamId: string;
  keyId: string;
  /** Contents of the Sign in with Apple key (.p8, PKCS #8 PEM). */
  privateKey: string;
  /** The App ID the app signs in with: the iOS bundle id. */
  clientId: string;
  /** Apple's server, or a local stand-in (scripts/apple-standin.ts). */
  baseUrl: string;
};

export const APPLE_ENV = {
  teamId: "APPLE_TEAM_ID",
  keyId: "APPLE_KEY_ID",
  privateKey: "APPLE_PRIVATE_KEY",
  clientId: "APPLE_CLIENT_ID",
  baseUrl: "APPLE_API_BASE_URL",
} as const;

/** The configuration from function secrets; `null` while any required one is missing. */
export function readAppleConfig(get: (name: string) => string | undefined): AppleConfig | null {
  const value = (name: string) => get(name)?.trim() ?? "";
  const config = {
    teamId: value(APPLE_ENV.teamId),
    keyId: value(APPLE_ENV.keyId),
    // Secrets set from one line keep the key's line breaks as "\n".
    privateKey: value(APPLE_ENV.privateKey).replace(/\\n/g, "\n"),
    clientId: value(APPLE_ENV.clientId),
    baseUrl: (value(APPLE_ENV.baseUrl) || APPLE_DEFAULT_BASE_URL).replace(/\/+$/, ""),
  };
  if (!config.teamId || !config.keyId || !config.privateKey || !config.clientId) return null;
  return config;
}

/** A refused or failed call to Apple. `appleError` is Apple's error code, when it sent one. */
export class AppleApiError extends Error {
  readonly status: number;
  readonly appleError: string | null;

  constructor(message: string, status: number, appleError: string | null = null) {
    super(message);
    this.name = "AppleApiError";
    this.status = status;
    this.appleError = appleError;
  }
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, "").replace(/\s+/g, "");
  if (!body) throw new Error("Apple private key is empty");
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

/**
 * The client secret: a JWT signed with ES256 by the Sign in with Apple key. Header `alg`
 * and `kid`; claims `iss` (team id), `iat`, `exp`, `aud` (Apple) and `sub` (client id).
 */
export async function appleClientSecret(
  config: AppleConfig,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(config.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signingInput = [
    base64UrlJson({ alg: "ES256", kid: config.keyId }),
    base64UrlJson({
      iss: config.teamId,
      iat: nowSeconds,
      exp: nowSeconds + CLIENT_SECRET_TTL_SECONDS,
      aud: APPLE_DEFAULT_BASE_URL,
      sub: config.clientId,
    }),
  ].join(".");
  // WebCrypto returns the raw r || s signature, which is the JWS form of ES256.
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64Url(new Uint8Array(signature))}`;
}

async function postForm(
  config: AppleConfig,
  path: "/auth/token" | "/auth/revoke",
  fields: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: await appleClientSecret(config),
    ...fields,
  });
  try {
    return await fetchImpl(`${config.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(APPLE_TIMEOUT_MS),
    });
  } catch (err) {
    throw new AppleApiError(`Apple ${path} unreachable: ${String(err)}`, 0);
  }
}

async function refusal(res: Response, path: string): Promise<AppleApiError> {
  let appleError: string | null = null;
  // Apple's errors are JSON ({"error": "invalid_grant"}); a proxy or outage page is not.
  if (res.headers.get("content-type")?.includes("json")) {
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") appleError = body.error;
    } catch (err) {
      console.error(`[apple] ${path} error body is not valid JSON`, err);
    }
  }
  return new AppleApiError(
    `Apple ${path} answered ${res.status} ${appleError ?? ""}`.trim(),
    res.status,
    appleError,
  );
}

/** The `sub` claim of an ID token Apple's own token endpoint returned. */
export function idTokenSubject(idToken: string): string | null {
  const payload = idToken.split(".")[1];
  if (!payload) return null;
  try {
    const json = atob(
      payload
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(payload.length / 4) * 4, "="),
    );
    const claims = JSON.parse(json) as { sub?: unknown };
    return typeof claims.sub === "string" && claims.sub ? claims.sub : null;
  } catch (err) {
    console.error("[apple] ID token payload is not readable", err);
    return null;
  }
}

/**
 * Exchanges the app's authorization code (single use, valid five minutes) for tokens.
 * No `redirect_uri`: the native sheet sends none, and Apple wants it only when the
 * authorization request had one.
 */
export async function exchangeAppleCode(
  config: AppleConfig,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ refreshToken: string; subject: string }> {
  const res = await postForm(
    config,
    "/auth/token",
    { code, grant_type: "authorization_code" },
    fetchImpl,
  );
  if (!res.ok) throw await refusal(res, "/auth/token");
  const body = (await res.json()) as { refresh_token?: unknown; id_token?: unknown };
  const subject = typeof body.id_token === "string" ? idTokenSubject(body.id_token) : null;
  if (typeof body.refresh_token !== "string" || !body.refresh_token || !subject) {
    throw new AppleApiError("Apple /auth/token answer has no refresh token or subject", res.status);
  }
  return { refreshToken: body.refresh_token, subject };
}

/** Revokes a refresh token. Apple answers 200 also for a token that was already invalid. */
export async function revokeAppleToken(
  config: AppleConfig,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const res = await postForm(
    config,
    "/auth/revoke",
    { token: refreshToken, token_type_hint: "refresh_token" },
    fetchImpl,
  );
  if (!res.ok) throw await refusal(res, "/auth/revoke");
}

type IdentityLike = {
  provider?: string;
  id?: string;
  provider_id?: string;
  identity_data?: Record<string, unknown> | null;
};

/** The Apple user ids (`sub`) of an account's Apple identities. */
export function appleSubjects(identities: readonly IdentityLike[] | null | undefined): string[] {
  const subjects = new Set<string>();
  for (const identity of identities ?? []) {
    if (identity.provider !== "apple") continue;
    for (const value of [identity.provider_id, identity.id, identity.identity_data?.sub]) {
      if (typeof value === "string" && value) subjects.add(value);
    }
  }
  return [...subjects];
}

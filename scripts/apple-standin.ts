/**
 * Local stand-in for the two Sign in with Apple REST endpoints the Edge Functions call,
 * for development and tests only (Apple cannot be reached without a real key and app).
 *
 *   bun scripts/apple-standin.ts            # http://127.0.0.1:4331
 *
 * Point the functions at it in supabase/functions/.env.local:
 *   APPLE_API_BASE_URL=http://host.docker.internal:4331
 *   APPLE_TEAM_ID=STANDINTEAM  APPLE_KEY_ID=STANDINKEY  APPLE_CLIENT_ID=com.candlelitwordbible.app
 *   APPLE_PRIVATE_KEY=<any P-256 PKCS #8 key; `bun scripts/apple-standin.ts --new-key` prints one>
 *
 * - POST /auth/token: checks the form and the client secret's shape (ES256 header with a
 *   kid; iss, sub = client_id, aud = https://appleid.apple.com, at most six months), not
 *   its signature. A code "standin-code:<sub>" returns a new refresh token and an ID token
 *   with that sub; "standin-expired" gets 400 invalid_grant, like a used or old code.
 * - POST /auth/revoke: records the token. While failing (POST /__fail) it answers 503.
 * - GET /__stats: codes exchanged and tokens revoked; POST /__reset clears them and stops
 *   failing.
 *
 * Not part of the app bundle or the deployed functions.
 */

const PORT = Number(process.env.APPLE_STANDIN_PORT ?? 4331);
const APPLE_AUDIENCE = "https://appleid.apple.com";
const MAX_SECRET_SECONDS = 15_777_000;

type Stats = { exchanged: string[]; revoked: string[]; failing: boolean };

function decodeSegment(segment: string): Record<string, unknown> | null {
  try {
    const json = Buffer.from(segment, "base64url").toString("utf8");
    const value = JSON.parse(json) as unknown;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch (err) {
    console.error("[apple-standin] undecodable JWT segment", err);
    return null;
  }
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** Why a client secret would be refused, or `null` when its shape is right. */
function clientSecretProblem(secret: string, clientId: string): string | null {
  const [header, claims, signature] = secret
    .split(".")
    .map((part, i) => (i < 2 ? decodeSegment(part) : part)) as [
    Record<string, unknown> | null,
    Record<string, unknown> | null,
    string | undefined,
  ];
  if (!header || !claims || !signature) return "not a JWT";
  if (header.alg !== "ES256" || typeof header.kid !== "string") return "header";
  if (typeof claims.iss !== "string" || !claims.iss) return "iss";
  if (claims.sub !== clientId) return "sub";
  if (claims.aud !== APPLE_AUDIENCE) return "aud";
  const iat = Number(claims.iat);
  const exp = Number(claims.exp);
  if (!Number.isFinite(iat) || !Number.isFinite(exp) || exp <= iat) return "iat/exp";
  if (exp - iat > MAX_SECRET_SECONDS || exp < Date.now() / 1000) return "expired or too long";
  if (Buffer.from(signature, "base64url").length !== 64) return "signature length";
  return null;
}

function invalid(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

/** The stand-in as a request handler, so tests can serve it in process. */
export function createAppleStandin(): { fetch: (req: Request) => Promise<Response>; stats: Stats } {
  const stats: Stats = { exchanged: [], revoked: [], failing: false };

  async function fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/__stats") return Response.json(stats);
    if (req.method === "POST" && url.pathname === "/__reset") {
      stats.exchanged.length = 0;
      stats.revoked.length = 0;
      stats.failing = false;
      return Response.json({ ok: true });
    }
    if (req.method === "POST" && url.pathname === "/__fail") {
      stats.failing = true;
      return Response.json({ ok: true });
    }
    if (
      req.method !== "POST" ||
      (url.pathname !== "/auth/token" && url.pathname !== "/auth/revoke")
    ) {
      return new Response("Not found", { status: 404 });
    }
    if (!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
      return invalid("invalid_request");
    }
    const form = new URLSearchParams(await req.text());
    const clientId = form.get("client_id") ?? "";
    const secret = form.get("client_secret") ?? "";
    if (!clientId || clientSecretProblem(secret, clientId)) return invalid("invalid_client");

    if (url.pathname === "/auth/token") {
      if (form.get("grant_type") !== "authorization_code") return invalid("unsupported_grant_type");
      const code = form.get("code") ?? "";
      const sub = code.startsWith("standin-code:") ? code.slice("standin-code:".length) : "";
      if (!sub) return invalid("invalid_grant");
      stats.exchanged.push(code);
      const now = Math.floor(Date.now() / 1000);
      const idToken = [
        base64UrlJson({ alg: "RS256", kid: "standin" }),
        base64UrlJson({ iss: APPLE_AUDIENCE, aud: clientId, sub, iat: now, exp: now + 600 }),
        "standin-signature",
      ].join(".");
      return Response.json({
        access_token: `standin-access-${crypto.randomUUID()}`,
        token_type: "Bearer",
        expires_in: 3600,
        refresh_token: `standin-refresh-${crypto.randomUUID()}`,
        id_token: idToken,
      });
    }

    const token = form.get("token") ?? "";
    if (!token || !["refresh_token", "access_token"].includes(form.get("token_type_hint") ?? "")) {
      return invalid("invalid_request");
    }
    if (stats.failing) return new Response("Service Unavailable", { status: 503 });
    stats.revoked.push(token);
    return new Response(null, { status: 200 });
  }

  return { fetch, stats };
}

/** A throwaway P-256 key in PKCS #8 PEM, the format of Apple's .p8 files. */
export async function newStandinKey(): Promise<string> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const lines = der.toString("base64").match(/.{1,64}/g) ?? [];
  return ["-----BEGIN PRIVATE KEY-----", ...lines, "-----END PRIVATE KEY-----"].join("\n");
}

if (import.meta.main) {
  if (process.argv.includes("--new-key")) {
    console.log((await newStandinKey()).replace(/\n/g, "\\n"));
  } else {
    const standin = createAppleStandin();
    Bun.serve({ port: PORT, hostname: "0.0.0.0", fetch: standin.fetch });
    console.log(`Apple stand-in on http://127.0.0.1:${PORT}`);
  }
}

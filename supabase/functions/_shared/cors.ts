// Origins of the Capacitor shell: iOS serves the bundle from capacitor://localhost,
// Android from https://localhost.
const NATIVE_ORIGINS = ["capacitor://localhost", "https://localhost"];

const ALLOWED_HEADERS = "authorization, x-client-info, apikey, content-type";

function normalize(origin: string): string {
  return origin.trim().replace(/\/+$/, "").toLowerCase();
}

/** Web origins from ALLOWED_WEB_ORIGINS (comma-separated, exact match) plus the native shell. */
export function allowedOrigins(): Set<string> {
  const web = (Deno.env.get("ALLOWED_WEB_ORIGINS") ?? "").split(",").map(normalize).filter(Boolean);
  return new Set([...NATIVE_ORIGINS, ...web]);
}

/**
 * Requests without an Origin header (native HTTP clients, server to server) are
 * not subject to CORS and pass; a browser origin must be on the list.
 */
export function isOriginAllowed(origin: string | null): boolean {
  return origin === null || allowedOrigins().has(normalize(origin));
}

/** CORS headers for a response to an allowed origin; none for requests without an Origin. */
export function corsHeaders(origin: string | null, methods: readonly string[]): HeadersInit {
  if (origin === null) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
    "Access-Control-Allow-Methods": [...methods, "OPTIONS"].join(", "),
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

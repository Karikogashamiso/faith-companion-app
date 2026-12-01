// Authentication of server-to-server webhooks. Uses Web Crypto only, so it runs in
// Deno and in the Bun tests.

const encoder = new TextEncoder();

/**
 * Compare two secrets in constant time. Both sides are hashed first, so neither the
 * length nor the position of the first difference shows in the timing.
 */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const ua = new Uint8Array(x);
  const ub = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < ua.length; i++) diff |= ua[i] ^ ub[i];
  return diff === 0;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Verify RevenueCat's `X-RevenueCat-Webhook-Signature: t=<unix seconds>,v1=<hex>`:
 * HMAC-SHA256 over `<t>.<raw body>` with the signing secret, and `t` within five
 * minutes of now.
 * https://www.revenuecat.com/docs/integrations/webhooks#webhook-signature-verification-hmac
 */
export async function verifySignature(
  header: string | null,
  rawBody: string,
  secret: string,
  nowSeconds: number,
): Promise<boolean> {
  if (!header) return false;
  const parts = new Map<string, string>();
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i > 0) parts.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  const t = parts.get("t");
  const v1 = parts.get("v1");
  if (!t || !v1 || !/^\d{1,12}$/.test(t)) return false;
  const matches = await safeEqual(await hmacHex(secret, `${t}.${rawBody}`), v1.toLowerCase());
  return matches && Math.abs(nowSeconds - Number(t)) <= SIGNATURE_TOLERANCE_SECONDS;
}

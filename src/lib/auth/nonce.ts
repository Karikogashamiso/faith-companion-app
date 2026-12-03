/**
 * The nonce of one native sign-in. The provider (Google, Apple) gets `hashed` and puts
 * it into the ID token; Supabase Auth gets `raw`, hashes it the same way and compares.
 */
export type SignInNonce = { raw: string; hashed: string };

const NONCE_BYTES = 32;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-256 of a string as lowercase hex, the form Supabase Auth compares against. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return hex(new Uint8Array(digest));
}

/** A fresh random nonce for every sign-in attempt. */
export async function createSignInNonce(): Promise<SignInNonce> {
  const raw = hex(crypto.getRandomValues(new Uint8Array(NONCE_BYTES)));
  return { raw, hashed: await sha256Hex(raw) };
}

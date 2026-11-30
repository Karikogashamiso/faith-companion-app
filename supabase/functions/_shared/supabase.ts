import { createClient, type SupabaseClient } from "./deps.ts";
import { requireEnv } from "./env.ts";

const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Client that acts as the caller: every query runs under RLS with the caller's JWT. */
export function userClient(token: string): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: NO_SESSION,
  });
}

let admin: SupabaseClient | undefined;

/**
 * Service-role client: bypasses RLS. Use it only for what RLS cannot express, and
 * scope every call to the user id from `requireUser`, never to an id from the request.
 */
export function adminClient(): SupabaseClient {
  admin ??= createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: NO_SESSION,
  });
  return admin;
}

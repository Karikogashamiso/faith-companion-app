import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { ApiError, apiErrorFromBody } from "./api-error";

export { ApiError, apiErrorMessage, QUIET_AI_ERRORS } from "./api-error";

/** Edge Functions the app calls (supabase/functions/<name>). */
export type FunctionName =
  | "delete-account"
  | "apple-token"
  | "ask-study"
  | "flag-answer"
  | "daily-devotional"
  | "explain-chapter"
  | "search-verses"
  | "related-verses";

type CallOptions = {
  /** Send the signed-in user's token (default). Public functions pass false. */
  signedIn?: boolean;
};

/**
 * Call an Edge Function by name. Resolves with its JSON result; rejects with an
 * ApiError whose message is safe to show.
 */
export async function callFunction<T = unknown>(
  name: FunctionName,
  body: Record<string, unknown> = {},
  { signedIn = true }: CallOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (signedIn) {
    // getSession refreshes an expired access token before returning it.
    const { data, error } = await supabase.auth.getSession();
    if (error) console.error(`[api] ${name}: getSession failed`, error);
    const token = data.session?.access_token;
    if (!token) throw new ApiError("unauthorized", 401);
    headers.Authorization = `Bearer ${token}`;
  }

  const { data, error } = await supabase.functions.invoke<T>(name, { body, headers });
  if (!error) return data as T;

  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch (parseErr) {
      console.error(`[api] ${name}: non-JSON error response`, res.status, parseErr);
    }
    throw apiErrorFromBody(res.status, parsed);
  }
  console.error(`[api] ${name}: request failed`, error);
  throw new ApiError("network", 0);
}

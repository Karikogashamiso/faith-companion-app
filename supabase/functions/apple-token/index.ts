import {
  AppleApiError,
  appleSubjects,
  exchangeAppleCode,
  readAppleConfig,
} from "../_shared/apple.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { adminClient } from "../_shared/supabase.ts";

// The one-time authorization code from the app's Sign in with Apple sheet.
const Input = z.object({ authorizationCode: z.string().min(1).max(2048) }).strict();

/**
 * Right after a Sign in with Apple, the app sends the authorization code here. It is
 * exchanged for a refresh token, which is stored for the caller so that `delete-account`
 * can revoke it. Only a code of the caller's own Apple identity is accepted.
 */
Deno.serve(
  defineFunction({ name: "apple-token", access: "user", input: Input }, async ({ user, input }) => {
    const config = readAppleConfig((name) => Deno.env.get(name));
    if (!config) {
      throw new ApiError("internal", {
        cause: new Error("Sign in with Apple secrets are not set"),
      });
    }

    const admin = adminClient();
    const { data: account, error: userError } = await admin.auth.admin.getUserById(user.id);
    if (userError || !account.user) throw new ApiError("internal", { cause: userError });
    const subjects = appleSubjects(account.user.identities);
    if (!subjects.length) {
      throw new ApiError("forbidden", { cause: new Error("Caller has no Apple identity") });
    }

    let tokens: Awaited<ReturnType<typeof exchangeAppleCode>>;
    try {
      tokens = await exchangeAppleCode(config, input.authorizationCode);
    } catch (err) {
      // A used, expired or foreign code is the client's problem; anything else is ours.
      if (err instanceof AppleApiError && err.appleError === "invalid_grant") {
        throw new ApiError("invalid_input", { cause: err });
      }
      throw new ApiError("internal", { cause: err });
    }
    if (!subjects.includes(tokens.subject)) {
      throw new ApiError("forbidden", { cause: new Error("Code belongs to another Apple user") });
    }

    const { error } = await admin.from("apple_sign_in_tokens").upsert(
      {
        user_id: user.id,
        refresh_token: tokens.refreshToken,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw new ApiError("internal", { cause: error });
    return { ok: true };
  }),
);

import { readAppleConfig, revokeAppleToken } from "../_shared/apple.ts";
import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { adminClient } from "../_shared/supabase.ts";
import { deleteAccount } from "./deletion.ts";

// No fields at all: the account deleted is always the caller's own.
const Input = z.object({}).strict();

Deno.serve(
  defineFunction({ name: "delete-account", access: "user", input: Input }, async ({ user }) => {
    const admin = adminClient();
    const apple = readAppleConfig((name) => Deno.env.get(name));
    await deleteAccount(user.id, {
      loadAppleToken: async (userId) => {
        const { data, error } = await admin
          .from("apple_sign_in_tokens")
          .select("refresh_token")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw error;
        return data?.refresh_token ?? null;
      },
      revokeAppleToken: apple ? (token) => revokeAppleToken(apple, token) : null,
      // Deleting an auth user needs the service role. Rows that reference the user
      // are removed by ON DELETE CASCADE.
      deleteUser: async (userId) => {
        const { error } = await admin.auth.admin.deleteUser(userId);
        if (error && error.status !== 404) throw new ApiError("internal", { cause: error });
      },
    });
    return { ok: true };
  }),
);

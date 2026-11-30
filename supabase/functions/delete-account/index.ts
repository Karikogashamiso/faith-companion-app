import { z } from "../_shared/deps.ts";
import { ApiError } from "../_shared/errors.ts";
import { defineFunction } from "../_shared/handler.ts";
import { adminClient } from "../_shared/supabase.ts";

// No fields at all: the account deleted is always the caller's own.
const Input = z.object({}).strict();

Deno.serve(
  defineFunction({ name: "delete-account", access: "user", input: Input }, async ({ user }) => {
    // Deleting an auth user needs the service role. Rows that reference the user
    // are removed by ON DELETE CASCADE.
    const { error } = await adminClient().auth.admin.deleteUser(user.id);
    if (error && error.status !== 404) throw new ApiError("internal", { cause: error });
    return { ok: true };
  }),
);

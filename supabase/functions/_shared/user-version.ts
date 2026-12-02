import { type BibleVersion, resolveVersionId, sortVersions } from "./bible-versions.ts";
import type { SupabaseClient } from "./deps.ts";
import { ApiError } from "./errors.ts";

/**
 * The translation to use for a user's saved default, as the app resolves it: the
 * default if that version has verses, otherwise the first version with verses.
 */
export async function resolveUserVersionId(
  db: SupabaseClient,
  preferredId: string | null,
): Promise<string> {
  const { data, error } = await db.rpc("versions_with_content");
  if (error) throw new ApiError("internal", { cause: error });
  const versionId = resolveVersionId(preferredId, sortVersions((data ?? []) as BibleVersion[]));
  if (!versionId) {
    throw new ApiError("internal", { cause: new Error("No translation has verses") });
  }
  return versionId;
}

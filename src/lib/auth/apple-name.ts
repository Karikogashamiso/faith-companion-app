/** The name parts Sign in with Apple returns, on the first authorization only. */
export type AppleName = { givenName: string | null; familyName: string | null };

/** User metadata keys Supabase's Apple guide uses for the name. */
export type AppleNameMetadata = { full_name: string; given_name?: string; family_name?: string };

/** The metadata to save for an Apple name, or `null` when Apple sent none. */
export function appleNameMetadata(name: AppleName): AppleNameMetadata | null {
  const given = name.givenName?.trim() || undefined;
  const family = name.familyName?.trim() || undefined;
  const full = [given, family].filter(Boolean).join(" ");
  if (!full) return null;
  return { full_name: full, given_name: given, family_name: family };
}

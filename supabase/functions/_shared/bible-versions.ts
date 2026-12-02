// Which translations a user may pick and in what order. Shared by the web app and the
// Edge Functions so both resolve a saved default to the same version; keep it free of
// imports.

export type BibleVersion = { id: string; name: string; abbreviation: string };

/**
 * Display order of the translations in every picker. The first entry is also the
 * fallback when a user has no usable default. Versions missing from this list
 * follow it alphabetically.
 */
export const VERSION_DISPLAY_ORDER = [
  "KJV",
  "WEB",
  "ASV",
  "BBE",
  "YLT",
  "DBY",
  "WBT",
  "AKJV",
  "BSB",
  "WEBBE",
  "DRA",
  "GNV",
  "JPS",
] as const;

function rank(abbreviation: string): number {
  const i = (VERSION_DISPLAY_ORDER as readonly string[]).indexOf(abbreviation);
  return i === -1 ? VERSION_DISPLAY_ORDER.length : i;
}

export function sortVersions<T extends BibleVersion>(versions: readonly T[]): T[] {
  return [...versions].sort(
    (a, b) =>
      rank(a.abbreviation) - rank(b.abbreviation) || a.abbreviation.localeCompare(b.abbreviation),
  );
}

/**
 * The version to use for a preferred id (a saved default or reading position):
 * the preferred one if it can be picked, otherwise the first pickable version.
 */
export function resolveVersionId(
  preferredId: string | null | undefined,
  pickable: readonly BibleVersion[],
): string | null {
  if (preferredId && pickable.some((v) => v.id === preferredId)) return preferredId;
  return pickable[0]?.id ?? null;
}

export function isPickable(id: string | null | undefined, pickable: readonly BibleVersion[]) {
  return !!id && pickable.some((v) => v.id === id);
}

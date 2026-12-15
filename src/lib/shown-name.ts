/** Shown in place of a name when the person has none. */
export const NAMELESS = "Member";

export const DISPLAY_NAME_HINT = "Shown to your groups and on your Prayer Wall posts.";

const letters =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/** The first letter or whole emoji of a name; `charAt(0)` would cut an emoji in half. */
export function nameInitial(name: string): string {
  const text = name.trim();
  const first = letters ? [...letters.segment(text)][0]?.segment : [...text][0];
  return (first ?? "?").toUpperCase();
}

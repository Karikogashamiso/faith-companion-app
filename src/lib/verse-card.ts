const LONG_VERSE_CHARS = 160;
const VERY_LONG_VERSE_CHARS = 320;

/** Text size for the verse of the day: long verses step down so the card stays a card. */
export function verseTextSize(text: string): "text-xl" | "text-lg" | "text-base" {
  if (text.length > VERY_LONG_VERSE_CHARS) return "text-base";
  if (text.length > LONG_VERSE_CHARS) return "text-lg";
  return "text-xl";
}

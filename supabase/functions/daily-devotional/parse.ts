/** Split the model's "REFLECTION: … PRAYER: …" output; null if either part is missing. */
export function parseDevotional(raw: string): { reflection: string; prayer: string } | null {
  const reflection = (raw.match(/REFLECTION:\s*([\s\S]*?)(?:\n\s*PRAYER:|$)/i)?.[1] ?? "").trim();
  const prayer = (raw.match(/PRAYER:\s*([\s\S]*)$/i)?.[1] ?? "").trim();
  return reflection && prayer ? { reflection, prayer } : null;
}

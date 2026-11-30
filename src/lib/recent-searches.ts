/** The signed-in user's recent Bible searches, kept on this device. */
const KEY = "fc_recent_searches";
const MAX = 6;

export function loadRecentSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Put `term` first in the list and return the new list. */
export function addRecentSearch(term: string): string[] {
  const t = term.trim();
  const base = loadRecentSearches();
  if (!t) return base;
  const next = [t, ...base.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("[recent-searches] could not save", err);
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    localStorage.removeItem(KEY);
  } catch (err) {
    console.warn("[recent-searches] could not clear", err);
  }
}

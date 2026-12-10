/** The last Listen catalogue seen on this device, so downloaded tracks can be found offline. */
const KEY = "fc_audio_catalogue";

export function loadCachedCatalogue<T>(): T[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return Array.isArray(v) ? (v as T[]) : null;
  } catch (err) {
    console.error("[audio-catalogue] could not read", err);
    return null;
  }
}

export function saveCachedCatalogue<T>(rows: T[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch (err) {
    console.error("[audio-catalogue] could not save", err);
  }
}

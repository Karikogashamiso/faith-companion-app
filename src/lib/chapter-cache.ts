// Offline chapter cache — stores previously opened Bible chapters in IndexedDB
// so they can be re-read without a network connection. Keyed by
// `${versionId}::${book}::${chapter}`. Small payloads (verse rows), so we keep
// the last ~200 chapters and evict oldest by `savedAt`.

const DB_NAME = "fc-bible";
const STORE = "chapters";
const MAX_ENTRIES = 200;

export type CachedVerse = {
  id: number;
  book: string;
  chapter: number;
  verse: number;
  text: string;
};

type Entry = {
  key: string;
  versionId: string;
  book: string;
  chapter: number;
  verses: CachedVerse[];
  savedAt: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "key" });
        store.createIndex("savedAt", "savedAt");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function keyFor(versionId: string, book: string, chapter: number) {
  return `${versionId}::${book}::${chapter}`;
}

export async function getCachedChapter(
  versionId: string,
  book: string,
  chapter: number,
): Promise<CachedVerse[] | null> {
  try {
    const db = await openDb();
    return await new Promise<CachedVerse[] | null>((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(keyFor(versionId, book, chapter));
      req.onsuccess = () => resolve((req.result as Entry | undefined)?.verses ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function putCachedChapter(
  versionId: string,
  book: string,
  chapter: number,
  verses: CachedVerse[],
): Promise<void> {
  if (!verses.length) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.put({
        key: keyFor(versionId, book, chapter),
        versionId,
        book,
        chapter,
        verses,
        savedAt: Date.now(),
      } satisfies Entry);
      tx.oncomplete = () => {
        db.close();
        void evictIfNeeded();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    /* ignore */
  }
}

async function evictIfNeeded(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const countReq = store.count();
      countReq.onsuccess = () => {
        const excess = countReq.result - MAX_ENTRIES;
        if (excess <= 0) {
          resolve();
          return;
        }
        const cursorReq = store.index("savedAt").openCursor();
        let removed = 0;
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || removed >= excess) {
            resolve();
            return;
          }
          cursor.delete();
          removed += 1;
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      };
      countReq.onerror = () => resolve();
      tx.oncomplete = () => db.close();
    });
  } catch {
    /* ignore */
  }
}

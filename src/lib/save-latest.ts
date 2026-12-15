/**
 * Saves values one at a time, in order. While a save runs only the newest value waits, so
 * a slow request never lands after a newer one.
 */
export function saveLatest<T>(save: (value: T) => Promise<unknown>) {
  let waiting: { value: T } | null = null;
  let running = false;

  async function run() {
    running = true;
    while (waiting) {
      const { value } = waiting;
      waiting = null;
      await save(value);
    }
    running = false;
  }

  return {
    push(value: T) {
      waiting = { value };
      if (!running) void run();
    },
    /** Drops the value still waiting. */
    clear() {
      waiting = null;
    },
  };
}

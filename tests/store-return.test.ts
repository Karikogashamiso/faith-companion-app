import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import {
  type AccessSnapshot,
  accessChanged,
  followAppReturns,
  readAgain,
  rememberStoreVisit,
  rereadUntilChanged,
  STORE_RETURN_DELAY_MS,
  STORE_RETURN_REREADS,
  STORE_VISIT_TTL_MS,
  takeStoreVisit,
} from "../src/lib/store-return";

const renewing: AccessSnapshot = {
  tier: "companion",
  isCompanion: true,
  expires_at: "2027-01-04T12:00:00+00:00",
  trial_ends_at: null,
  willRenew: true,
  storeSubscriptions: ["PLAY_STORE"],
};
const cancelled: AccessSnapshot = { ...renewing, willRenew: false };

describe("store return timing", () => {
  it("reads for about 20 seconds after the return", () => {
    expect(STORE_RETURN_REREADS * STORE_RETURN_DELAY_MS).toBe(20_000);
  });
});

describe("accessChanged", () => {
  it("is false for the same access", () => {
    expect(accessChanged(renewing, { ...renewing, storeSubscriptions: ["PLAY_STORE"] })).toBe(
      false,
    );
  });
  it("sees a change in any field a store can change", () => {
    const changes: Partial<AccessSnapshot>[] = [
      { willRenew: false },
      { willRenew: null },
      { isCompanion: false, tier: "free" },
      { tier: "companion_gift" },
      { expires_at: "2027-02-04T12:00:00+00:00" },
      { trial_ends_at: "2026-12-11T12:00:00+00:00" },
      { storeSubscriptions: [] },
      { storeSubscriptions: ["APP_STORE", "PLAY_STORE"] },
    ];
    for (const change of changes)
      expect(accessChanged(renewing, { ...renewing, ...change })).toBe(true);
  });
});

describe("readAgain", () => {
  it("reads again while nothing changed and re-reads are left", () => {
    expect(readAgain({ reads: 1, changed: false, stopped: false })).toBe(true);
    expect(readAgain({ reads: STORE_RETURN_REREADS, changed: false, stopped: false })).toBe(true);
  });
  it("stops once the change is seen", () => {
    expect(readAgain({ reads: 1, changed: true, stopped: false })).toBe(false);
  });
  it("stops when the re-reads run out", () => {
    expect(readAgain({ reads: STORE_RETURN_REREADS + 1, changed: false, stopped: false })).toBe(
      false,
    );
  });
  it("stops when the app left the front or the screen is gone", () => {
    expect(readAgain({ reads: 1, changed: false, stopped: true })).toBe(false);
  });
});

describe("store visit", () => {
  afterEach(() => void takeStoreVisit());

  it("is taken once, by the first return after the link", () => {
    expect(takeStoreVisit()).toBeNull();
    rememberStoreVisit(renewing, 1_000);
    expect(takeStoreVisit(2_000)).toEqual(renewing);
    expect(takeStoreVisit(3_000)).toBeNull();
  });
  it("is forgotten when the return comes much later", () => {
    rememberStoreVisit(renewing, 0);
    expect(takeStoreVisit(STORE_VISIT_TTL_MS + 1)).toBeNull();
  });
  it("is not kept without a known access", () => {
    rememberStoreVisit(renewing, 0);
    rememberStoreVisit(null, 0);
    expect(takeStoreVisit(1)).toBeNull();
  });
  it("is not taken while a re-read runs, so only one runs at a time", async () => {
    let release = () => {};
    const controller = new AbortController();
    const run = rereadUntilChanged({
      before: renewing,
      read: () => new Promise((resolve) => (release = () => resolve(cancelled))),
      signal: controller.signal,
      delayMs: 0,
    });
    rememberStoreVisit(renewing, 0);
    expect(takeStoreVisit(1)).toBeNull();
    release();
    await run;
    expect(takeStoreVisit(1)).toEqual(renewing);
  });
});

describe("rereadUntilChanged", () => {
  function reader(answers: (AccessSnapshot | Error)[]) {
    let reads = 0;
    const read = async () => {
      const answer = answers[Math.min(reads, answers.length - 1)];
      reads++;
      if (answer instanceof Error) throw answer;
      return answer;
    };
    return { read, reads: () => reads };
  }

  it("stops at the first answer that differs, with no further reads", async () => {
    const r = reader([renewing, renewing, cancelled, renewing]);
    const shown: AccessSnapshot[] = [];
    await rereadUntilChanged({
      before: renewing,
      read: r.read,
      onRead: (a) => shown.push(a),
      signal: new AbortController().signal,
      delayMs: 0,
    });
    expect(r.reads()).toBe(3);
    expect(shown.at(-1)).toEqual(cancelled);
  });
  it("reads once when the first answer already differs", async () => {
    const r = reader([cancelled]);
    await rereadUntilChanged({
      before: renewing,
      read: r.read,
      signal: new AbortController().signal,
      delayMs: 0,
    });
    expect(r.reads()).toBe(1);
  });
  it("gives up after the first read and the re-reads", async () => {
    const r = reader([renewing]);
    await rereadUntilChanged({
      before: renewing,
      read: r.read,
      signal: new AbortController().signal,
      delayMs: 0,
    });
    expect(r.reads()).toBe(1 + STORE_RETURN_REREADS);
  });
  it("counts a failed read as a try and goes on", async () => {
    const r = reader([new Error("offline"), cancelled]);
    const errors = console.error;
    console.error = () => {};
    try {
      await rereadUntilChanged({
        before: renewing,
        read: r.read,
        signal: new AbortController().signal,
        delayMs: 0,
      });
    } finally {
      console.error = errors;
    }
    expect(r.reads()).toBe(2);
  });
  it("stops at once when aborted during the wait, without reading again", async () => {
    const r = reader([renewing]);
    const controller = new AbortController();
    const run = rereadUntilChanged({
      before: renewing,
      read: r.read,
      signal: controller.signal,
      delayMs: 60_000,
    });
    await Bun.sleep(0);
    controller.abort();
    await run;
    expect(r.reads()).toBe(1);
  });
  it("drops an answer that arrives after the abort", async () => {
    let release = () => {};
    const controller = new AbortController();
    const shown: AccessSnapshot[] = [];
    const run = rereadUntilChanged({
      before: renewing,
      read: () => new Promise((resolve) => (release = () => resolve(cancelled))),
      onRead: (a) => shown.push(a),
      signal: controller.signal,
      delayMs: 0,
    });
    controller.abort();
    release();
    await run;
    expect(shown).toEqual([]);
  });
});

describe("followAppReturns", () => {
  const target = new EventTarget();
  const doc = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  };
  const show = (state: DocumentVisibilityState) => {
    doc.visibilityState = state;
    target.dispatchEvent(new Event("visibilitychange"));
  };
  const g = globalThis as { document?: unknown };
  const saved = g.document;
  beforeAll(() => {
    g.document = doc;
  });
  afterAll(() => {
    g.document = saved;
  });
  afterEach(() => void takeStoreVisit());

  function watch(answer: AccessSnapshot) {
    const calls = { reads: 0, returns: 0 };
    const stop = followAppReturns({
      read: async () => {
        calls.reads++;
        return answer;
      },
      onReturn: () => calls.returns++,
    });
    return { calls, stop };
  }

  it("never re-reads on an ordinary return", async () => {
    const { calls, stop } = watch(renewing);
    show("hidden");
    show("visible");
    await Bun.sleep(10);
    expect(calls).toEqual({ reads: 0, returns: 1 });
    stop();
  });
  it("re-reads on the first return after a store link, then stops on the change", async () => {
    const { calls, stop } = watch(cancelled);
    rememberStoreVisit(renewing);
    show("hidden");
    show("visible");
    await Bun.sleep(10);
    expect(calls).toEqual({ reads: 1, returns: 0 });
    show("hidden");
    show("visible");
    await Bun.sleep(10);
    expect(calls).toEqual({ reads: 1, returns: 1 });
    stop();
  });
  it("stops when the app goes to the background again", async () => {
    const { calls, stop } = watch(renewing);
    rememberStoreVisit(renewing);
    show("hidden");
    show("visible");
    await Bun.sleep(10);
    show("hidden");
    await Bun.sleep(STORE_RETURN_DELAY_MS + 200);
    expect(calls.reads).toBe(1);
    stop();
  });
  it("stops when the screen unsubscribes", async () => {
    const { calls, stop } = watch(renewing);
    rememberStoreVisit(renewing);
    show("hidden");
    show("visible");
    await Bun.sleep(10);
    stop();
    await Bun.sleep(STORE_RETURN_DELAY_MS + 200);
    expect(calls.reads).toBe(1);
  });
});

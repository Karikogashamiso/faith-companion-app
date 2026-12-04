import { describe, expect, it } from "bun:test";
import { FOREGROUND_RELOAD_GAP_MS, onPageVisible, reloadOnReturn } from "../src/lib/app-foreground";

describe("reloadOnReturn", () => {
  const now = 1_000_000;
  it("reloads when nothing was loaded yet or the last load is old enough", () => {
    expect(reloadOnReturn(null, false, now)).toBe(true);
    expect(reloadOnReturn(now - FOREGROUND_RELOAD_GAP_MS, false, now)).toBe(true);
  });
  it("skips a return that comes right after a load", () => {
    expect(reloadOnReturn(now - FOREGROUND_RELOAD_GAP_MS + 1, false, now)).toBe(false);
    expect(reloadOnReturn(now, false, now)).toBe(false);
  });
  it("skips a return while a load is still running", () => {
    expect(reloadOnReturn(null, true, now)).toBe(false);
    expect(reloadOnReturn(now - 60_000, true, now)).toBe(false);
  });
});

describe("onPageVisible", () => {
  function fakeDocument() {
    const target = new EventTarget();
    const doc = {
      visibilityState: "visible" as DocumentVisibilityState,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      show(state: DocumentVisibilityState) {
        doc.visibilityState = state;
        target.dispatchEvent(new Event("visibilitychange"));
      },
    };
    return doc;
  }

  it("calls back once per return to the page, not when it is hidden", () => {
    const doc = fakeDocument();
    let calls = 0;
    onPageVisible(() => calls++, doc);
    doc.show("hidden");
    expect(calls).toBe(0);
    doc.show("visible");
    expect(calls).toBe(1);
    doc.show("hidden");
    doc.show("visible");
    expect(calls).toBe(2);
  });
  it("stops after unsubscribing", () => {
    const doc = fakeDocument();
    let calls = 0;
    const stop = onPageVisible(() => calls++, doc);
    stop();
    doc.show("hidden");
    doc.show("visible");
    expect(calls).toBe(0);
  });
});

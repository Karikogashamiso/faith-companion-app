import { describe, expect, it } from "bun:test";
import {
  FOREGROUND_RELOAD_GAP_MS,
  onPageVisibility,
  reloadOnReturn,
} from "../src/lib/app-foreground";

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

describe("onPageVisibility", () => {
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

  it("reports each time the page is hidden and shown again", () => {
    const doc = fakeDocument();
    const seen: boolean[] = [];
    onPageVisibility((visible) => seen.push(visible), doc);
    doc.show("hidden");
    doc.show("visible");
    doc.show("hidden");
    doc.show("visible");
    expect(seen).toEqual([false, true, false, true]);
  });
  it("stops after unsubscribing", () => {
    const doc = fakeDocument();
    const seen: boolean[] = [];
    const stop = onPageVisibility((visible) => seen.push(visible), doc);
    stop();
    doc.show("hidden");
    doc.show("visible");
    expect(seen).toEqual([]);
  });
});

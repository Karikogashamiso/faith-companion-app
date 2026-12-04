import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { SCROLL_RETURN_TIMEOUT_MS, scrollEntryKey, scrollReturnStep } from "@/lib/scroll-return";

const USER_INPUT = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Scrolls to `target` once the page is tall enough. Until the time is up the browser's
 * scroll anchoring is off, so content that arrives above does not move the page away.
 * Any touch, wheel or key ends it.
 */
function returnTo(target: number): () => void {
  const start = performance.now();
  const root = document.documentElement;
  const anchoring = root.style.overflowAnchor;
  root.style.overflowAnchor = "none";
  let frame = 0;
  let timer = 0;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    root.style.overflowAnchor = anchoring;
    for (const type of USER_INPUT) removeEventListener(type, stop, true);
  };
  for (const type of USER_INPUT) addEventListener(type, stop, { capture: true, passive: true });

  const settle = () => {
    timer = window.setTimeout(
      stop,
      Math.max(0, SCROLL_RETURN_TIMEOUT_MS - (performance.now() - start)),
    );
  };
  const tick = () => {
    if (stopped) return;
    const step = scrollReturnStep({
      target,
      scrollY: window.scrollY,
      maxScroll: root.scrollHeight - window.innerHeight,
      elapsedMs: performance.now() - start,
    });
    if (step === "wait") {
      frame = requestAnimationFrame(tick);
    } else if (step === "stop") {
      stop();
    } else {
      if (step === "scroll") window.scrollTo({ top: target, left: 0, behavior: "instant" });
      settle();
    }
  };
  tick();
  return stop;
}

/**
 * Going back to a screen lands where the person left it, also when the screen loads its
 * content after it renders. The router restores the position at render, when such a
 * screen is still too short; this finishes the job once the content has arrived.
 */
export function useScrollReturn() {
  const router = useRouter();
  useEffect(() => {
    const left = new Map<string, number>();
    let cancel: (() => void) | null = null;
    const offBeforeLoad = router.subscribe("onBeforeLoad", (event) => {
      cancel?.();
      cancel = null;
      if (event.fromLocation) left.set(scrollEntryKey(event.fromLocation), window.scrollY);
    });
    const offRendered = router.subscribe("onRendered", (event) => {
      cancel?.();
      cancel = null;
      if (
        event.fromLocation &&
        scrollEntryKey(event.fromLocation) === scrollEntryKey(event.toLocation)
      ) {
        return;
      }
      const target = left.get(scrollEntryKey(event.toLocation));
      if (target) cancel = returnTo(target);
    });
    return () => {
      offBeforeLoad();
      offRendered();
      cancel?.();
    };
  }, [router]);
}

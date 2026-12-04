/** How long a return to an earlier screen keeps watching its content arrive. */
export const SCROLL_RETURN_TIMEOUT_MS = 2500;

/** The key the router gives one history entry, so going back finds that entry's position. */
export function scrollEntryKey(location: { href: string; state: { __TSR_key?: string } }): string {
  return location.state.__TSR_key ?? location.href;
}

/**
 * The next move while returning to `target`: "reached" when the page is there, "scroll"
 * once it is tall enough, "wait" for more content, "stop" when the time is up.
 */
export function scrollReturnStep({
  target,
  scrollY,
  maxScroll,
  elapsedMs,
  timeoutMs = SCROLL_RETURN_TIMEOUT_MS,
}: {
  target: number;
  scrollY: number;
  maxScroll: number;
  elapsedMs: number;
  timeoutMs?: number;
}): "reached" | "scroll" | "wait" | "stop" {
  if (elapsedMs > timeoutMs) return "stop";
  if (Math.abs(scrollY - target) <= 1) return "reached";
  return maxScroll >= target - 1 ? "scroll" : "wait";
}

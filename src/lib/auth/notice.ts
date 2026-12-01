/**
 * A message handed from a return route (OAuth callback, email link) to the
 * sign-in screen, so it does not have to travel in the URL. Kept in memory:
 * the hand-over is a client-side navigation within the same page load.
 */
export type AuthNotice = { kind: "error" | "info"; text: string };

let pending: AuthNotice | null = null;

export function setAuthNotice(notice: AuthNotice): void {
  pending = notice;
}

/** Returns the pending notice once and clears it. */
export function takeAuthNotice(): AuthNotice | null {
  const notice = pending;
  pending = null;
  return notice;
}

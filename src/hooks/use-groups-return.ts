import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

declare module "@tanstack/history" {
  interface HistoryState {
    /** How many entries back the groups list is, on the screens of a group opened from it. */
    groupsBack?: number;
  }
}

/** The history state of a group screen opened from another group screen. */
export function oneFurtherFromGroups(state: { groupsBack?: number }) {
  return state.groupsBack ? { groupsBack: state.groupsBack + 1 } : {};
}

/**
 * Goes to the groups list and keeps the group's screens out of the way back: steps back to
 * the list the group was opened from, or puts the list in place of this screen.
 */
export function useGroupsReturn() {
  const router = useRouter();
  return useCallback(() => {
    const { groupsBack } = router.state.location.state;
    if (groupsBack) router.history.go(-groupsBack);
    else void router.navigate({ to: "/groups", replace: true });
  }, [router]);
}

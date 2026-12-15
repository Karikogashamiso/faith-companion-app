import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

declare module "@tanstack/history" {
  interface HistoryState {
    /** How many entries back the groups list is, on the screens of a group opened from it. */
    groupsBack?: number;
    /** The entry before this one is the group this prayer request was opened from. */
    groupBehind?: boolean;
  }
}

/** The history state of a prayer request opened from its group. */
export function openedFromGroup(state: { groupsBack?: number }) {
  return {
    groupBehind: true,
    ...(state.groupsBack ? { groupsBack: state.groupsBack + 1 } : {}),
  };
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

/**
 * Goes from a prayer request that is gone to its group, and leaves the request out of the
 * way back: steps back to the group, or puts the group in place of this screen.
 */
export function useGroupReturn(groupId: string) {
  const router = useRouter();
  return useCallback(() => {
    if (router.state.location.state.groupBehind) router.history.back();
    else void router.navigate({ to: "/groups/$groupId", params: { groupId }, replace: true });
  }, [router, groupId]);
}

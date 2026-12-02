import { useEffect, useRef } from "react";
import { takeBackButton } from "@/lib/native-back";

/**
 * While mounted and `enabled`, the Android back button calls `onBack` instead of leaving
 * the screen. Used by steps, menus and edit modes that live inside one route, such as the
 * emailed-code step of `/auth`; the newest enabled one wins.
 */
export function useBackButton(onBack: () => void, enabled = true) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!enabled) return;
    return takeBackButton(() => latest.current());
  }, [enabled]);
}

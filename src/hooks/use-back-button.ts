import { useEffect, useRef } from "react";
import { takeBackButton } from "@/lib/native-back";

/**
 * While mounted, the Android back button calls `onBack` instead of leaving the screen.
 * Used by steps that live inside one route, such as the emailed-code step of `/auth`.
 */
export function useBackButton(onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => takeBackButton(() => latest.current()), []);
}

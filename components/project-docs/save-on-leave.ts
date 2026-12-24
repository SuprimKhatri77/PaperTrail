"use client";

import { useEffect } from "react";

import { useLatest } from "./undo";

/**
 * Calls `save` when the page may be about to go: a reload or a closed tab
 * (`pagehide`), or the tab going to the background (`visibilitychange`), after
 * which a phone may close it without a `pagehide`. Neither unmounts the page, so
 * a save waiting on a timer, or one in an unmount cleanup, would be lost. An
 * IndexedDB write started here usually finishes. `save` should do nothing when
 * there's nothing new to save: both events can fire for one reload.
 */
export function useSaveOnLeave(save: () => void) {
  const latest = useLatest(save);
  useEffect(() => {
    const onPageHide = () => latest.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") latest.current();
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [latest]);
}

"use client";

import { useEffect, useMemo, useRef } from "react";

/**
 * Wraps `callback` so it runs once input settles: each `run` restarts the
 * timer, and only the last call fires after `delay` ms. `cancel` drops a
 * pending call, and so does unmounting. Use it for search boxes so typing
 * doesn't send a request per keystroke.
 */
export function useDebouncedCallback<Args extends unknown[]>(callback: (...args: Args) => void, delay = 300) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(callback);

  useEffect(() => {
    latest.current = callback;
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return useMemo(
    () => ({
      run: (...args: Args) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => latest.current(...args), delay);
      },
      cancel: () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
      },
    }),
    [delay],
  );
}

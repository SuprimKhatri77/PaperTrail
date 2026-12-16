"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

/** The latest value of something, for a toast's action that runs after later edits. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

/** A toast's undo after more editing would throw that editing away, so it says so instead. */
export function changedSince() {
  toast("It has changed since", { description: "Undo only works straight after." });
}

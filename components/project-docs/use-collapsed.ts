"use client";

import { useEffect, useState } from "react";

/*
 * The sections folded shut in the form, by id. Remembered in this browser
 * (section ids are unique, so one list serves both kinds of draft); with
 * storage blocked they still fold for this page view.
 */

const STORAGE_KEY = "pd-collapsed";
/** The most ids kept, the latest last: old drafts' ids drop off. */
const MAX_KEPT = 300;

function read(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** [collapsed ids, fold(ids, shut)]. Empty on the server (the form isn't drawn there). */
export function useCollapsed() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() =>
    typeof window === "undefined" ? new Set() : new Set(read()),
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed].slice(-MAX_KEPT)));
    } catch {
      // Storage blocked: the state keeps it for this page view.
    }
  }, [collapsed]);

  /** Folds `ids` shut, or opens them. */
  function fold(ids: readonly string[], shut: boolean) {
    setCollapsed((current) => {
      if (ids.every((id) => current.has(id) === shut)) return current;
      const next = new Set(current);
      for (const id of ids) {
        if (shut) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return [collapsed, fold] as const;
}

"use client";

import { type RefObject, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

/*
 * Folds a chapter (a top-level section) shut once the student has filled in
 * everything in it, so the sections left open are the ones still to write.
 * Only when it becomes complete: a chapter complete when the draft opens stays
 * as it is, and one the student opens again stays open until it has something
 * to fill in and is completed again. While the student is still in it (typing
 * the last part's first word completes it), the fold waits for them to leave.
 */

type Chapter = { id: string; label: string };

export function useAutoFold({
  chapters,
  toFill,
  draft,
  pane,
  collapsed,
  fold,
}: {
  /** The top-level sections, in order, each named as the toast names it (e.g. "Chapter 3 Design"). */
  chapters: readonly Chapter[];
  /** How many things are left to fill in, by section id (counting its sub-sections'). */
  toFill: ReadonlyMap<string, number>;
  /** Changes when another draft opens: what was complete before then isn't news. */
  draft: number;
  /** The form's scrolling pane. */
  pane: RefObject<HTMLElement | null>;
  collapsed: ReadonlySet<string>;
  fold: (ids: readonly string[], shut: boolean) => void;
}) {
  // The chapters with something left to fill in, as last seen, and the draft they were seen in.
  const seen = useRef<{ draft: number; open: ReadonlySet<string> } | null>(null);
  // Chapters just completed, waiting for the student to leave them.
  const waiting = useRef(new Map<string, string>());
  const latest = useRef({ collapsed, fold });
  const timer = useRef(0);
  useEffect(() => {
    latest.current = { collapsed, fold };
  });

  /** Folds the waiting chapters the student isn't in (nor busy in a dialog or a menu opened from one). */
  const settle = useRef(() => {
    const root = pane.current;
    if (!root || waiting.current.size === 0 || busyElsewhere()) return;
    for (const [id, label] of waiting.current) {
      const section = root.querySelector(`[id="edit-${CSS.escape(id)}"]`);
      if (!section) {
        waiting.current.delete(id);
        continue;
      }
      if (section.contains(document.activeElement)) continue;
      waiting.current.delete(id);
      // Folded by hand meanwhile: nothing to do or say.
      if (latest.current.collapsed.has(id)) continue;
      foldKeepingPlace(root, section, () => latest.current.fold([id], true));
      toast(`${label} is filled in, so it's folded`, {
        id: `auto-fold-${id}`,
        action: { label: "Undo", onClick: () => latest.current.fold([id], false) },
      });
    }
  });

  useEffect(() => {
    const open = new Set(chapters.filter((chapter) => toFill.get(chapter.id)).map((chapter) => chapter.id));
    const before = seen.current?.draft === draft ? seen.current.open : null;
    seen.current = { draft, open };
    if (!before) {
      waiting.current.clear();
      return;
    }
    for (const chapter of chapters) {
      if (before.has(chapter.id) && !open.has(chapter.id)) waiting.current.set(chapter.id, chapter.label);
    }
    // Something to fill in again (or gone) before the student left it: no longer waiting.
    for (const id of waiting.current.keys()) {
      if (open.has(id) || !chapters.some((chapter) => chapter.id === id)) waiting.current.delete(id);
    }
    soon();
  }, [chapters, toFill, draft]);

  /** Settles after this task: outside React's commit (flushSync can't run there), and once focus has landed. */
  function soon() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => settle.current(), 0);
  }

  // Leaving a chapter (focus moves elsewhere, or a dialog closes) folds it.
  useEffect(() => {
    document.addEventListener("focusout", soon);
    return () => {
      document.removeEventListener("focusout", soon);
      window.clearTimeout(timer.current);
    };
  }, []);
}

/**
 * Whether the student is in a dialog (e.g. the canvas), or in a menu or popover opened from a field: these float
 * outside the form, and focus goes back to where they were opened from when they close.
 */
function busyElsewhere() {
  if (document.querySelector('[aria-modal="true"]')) return true;
  const active = document.activeElement;
  return Boolean(
    active?.closest('[data-radix-popper-content-wrapper], [role="menu"], [role="dialog"], [role="listbox"]'),
  );
}

/**
 * Folds `section` without moving what the student is looking at: the focused field, or, when the section is
 * scrolled past, the part after it stays where it was on screen.
 */
function foldKeepingPlace(pane: HTMLElement, section: Element, foldIt: () => void) {
  const active = document.activeElement;
  const above = section.getBoundingClientRect().bottom <= pane.getBoundingClientRect().top;
  const anchor =
    active instanceof HTMLElement && active !== document.body && pane.contains(active) && !section.contains(active)
      ? active
      : above
        ? section.nextElementSibling
        : null;
  const before = anchor?.getBoundingClientRect().top;
  flushSync(foldIt);
  if (anchor && before !== undefined && anchor.isConnected) {
    pane.scrollTop += anchor.getBoundingClientRect().top - before;
  }
}

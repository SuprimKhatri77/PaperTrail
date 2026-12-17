"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import { ActiveMarker } from "@/components/ui/active-marker";
import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";

/*
 * The writer's left column: every part of the document in order (the cover
 * details, the front pages you write, then the sections two levels deep).
 * Picking one scrolls the form and the pages to it; the part being edited is
 * marked as the form scrolls, and a dot marks parts still to fill in (a
 * chapter says how many things are left in it).
 */

export type NavItem = {
  /** The form's anchor is `edit-<id>`. */
  id: string;
  label: string;
  /** The number printed before the label ("2", "2.1"), if any. */
  number?: string;
  depth: 1 | 2;
  /** Something in this part (or below it) is still to fill in. */
  gap: boolean;
  /** How many things are left in it, shown in place of the dot (on chapters). */
  left?: number;
  /** Where it sits in the preview: an element id, or "cover". */
  preview: string;
};

export type NavGroup = { title: string; items: NavItem[] };

/** Below this distance from the form's top, a part counts as the one being edited. */
const activeOffset = 48;

export function Navigator({
  groups,
  pane,
  onSelect,
  className,
}: {
  groups: NavGroup[];
  /** The scrolling form whose `edit-<id>` anchors the items point at. */
  pane: RefObject<HTMLElement | null>;
  onSelect: (item: NavItem) => void;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const ids = groups.flatMap((group) => group.items.map((item) => item.id)).join(" ");
  const list = useRef<HTMLElement>(null);
  // A part just picked stays marked while the form glides to it (not every part it passes).
  const pinned = useRef(0);

  // Track the part at the top of the form while it scrolls (and when parts are added or removed).
  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    const list = ids.split(" ");
    let frame = 0;
    function measure() {
      frame = 0;
      // Hidden (the pages tab on a narrower screen): nothing to measure.
      if (!element || element.offsetParent === null || Date.now() < pinned.current) return;
      const top = element.getBoundingClientRect().top + activeOffset;
      let current = list[0] ?? null;
      for (const id of list) {
        const anchor = element.querySelector(`[id="edit-${CSS.escape(id)}"]`);
        if (anchor && anchor.getBoundingClientRect().top <= top) current = id;
      }
      // Scrolled to the end: the last part may never reach the top.
      if (element.scrollTop + element.clientHeight >= element.scrollHeight - 2) {
        for (const id of list) {
          const anchor = element.querySelector(`[id="edit-${CSS.escape(id)}"]`);
          if (anchor && anchor.getBoundingClientRect().top < element.getBoundingClientRect().bottom) current = id;
        }
      }
      setActive(current);
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(measure);
    }
    // The glide is over, or the student scrolls themselves: track again.
    function unpin() {
      pinned.current = 0;
      onScroll();
    }
    measure();
    element.addEventListener("scroll", onScroll, { passive: true });
    element.addEventListener("scrollend", unpin);
    element.addEventListener("wheel", unpin, { passive: true });
    element.addEventListener("touchstart", unpin, { passive: true });
    // Shown again, or parts grew or shrank above the top.
    const resize = new ResizeObserver(onScroll);
    resize.observe(element);
    if (element.firstElementChild) resize.observe(element.firstElementChild);
    return () => {
      element.removeEventListener("scroll", onScroll);
      element.removeEventListener("scrollend", unpin);
      element.removeEventListener("wheel", unpin);
      element.removeEventListener("touchstart", unpin);
      resize.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [pane, ids]);

  // Keep the marked part in sight in a long list (moving the list only, never the page).
  useEffect(() => {
    const nav = list.current;
    const button = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!nav || !button) return;
    const top = button.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    if (top < nav.scrollTop + 48) nav.scrollTop = Math.max(0, top - 48);
    else if (top + button.offsetHeight > nav.scrollTop + nav.clientHeight - 48)
      nav.scrollTop = top + button.offsetHeight - nav.clientHeight + 48;
  }, [active]);

  return (
    <nav ref={list} aria-label="Document parts" className={cn("relative min-h-0 overflow-y-auto py-3", className)}>
      {/* Like the site's other lists: the hover glides from part to part, and the marker slides to the current one. */}
      <HoverGlide items="button">
        <ActiveMarker selector='[aria-current="location"]' />
        {groups.map((group) => (
          <div key={group.title} className="mb-3">
            <p className="px-4 pt-1 pb-1.5 font-mono text-[11px] text-ink-muted">{group.title}</p>
            <ul>
              {group.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    title={item.number ? `${item.number} ${item.label}` : item.label}
                    onClick={() => {
                      pinned.current = Date.now() + 2500;
                      setActive(item.id);
                      onSelect(item);
                    }}
                    aria-current={active === item.id ? "location" : undefined}
                    className={cn(
                      "relative flex w-full items-baseline gap-2 py-1 pr-3 text-left text-[13px] leading-snug text-ink-muted transition-colors duration-200 hover:text-ink",
                      item.depth === 1 ? "pl-4" : "pl-9",
                      active === item.id && "text-ink",
                    )}
                  >
                    {item.depth === 2 ? (
                      <span aria-hidden className="absolute inset-y-0 left-[1.4rem] w-px bg-line" />
                    ) : null}
                    {item.number ? (
                      <span className="tabular shrink-0 font-mono text-[11px] text-ink-faint">{item.number}</span>
                    ) : null}
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        item.depth === 1 && "text-ink-soft",
                        active === item.id && "text-ink",
                      )}
                    >
                      {item.label}
                    </span>
                    {item.gap && item.left ? (
                      <span className="tabular shrink-0 font-mono text-[11px] text-ink-faint">
                        {item.left}
                        <span className="sr-only"> still to fill in</span>
                      </span>
                    ) : item.gap ? (
                      <span className="shrink-0 self-center">
                        <span aria-hidden className="block size-1.5 rounded-full border border-ink-faint" />
                        <span className="sr-only">(still to fill in)</span>
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </HoverGlide>
    </nav>
  );
}

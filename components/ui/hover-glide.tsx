"use client";

import { useEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type Box = { x: number; y: number; width: number; height: number };

/**
 * langfuse.com's hover: a soft highlight with square brackets at its corners
 * that glides from the item you left to the one you point at (or focus),
 * instead of each item lighting up on its own. Wrap a list; every element
 * matching `items` inside it gets the highlight. Without a pointer (touch) it
 * stays hidden, and reduced motion turns the glide into a jump.
 */
export function HoverGlide({
  items = "a[href], button",
  pad = 0,
  className,
  children,
}: {
  /** Which descendants the highlight snaps to. */
  items?: string;
  /** Extra room around each item, for links that have no padding of their own. */
  pad?: number;
  className?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  // Menus (Radix Select) move focus to their panel as the pointer goes from
  // option to option; that blur must not hide the highlight mid-glide.
  const pointerInside = useRef(false);
  const [box, setBox] = useState<Box | null>(null);
  const [shown, setShown] = useState(false);
  // Appearing after being hidden: place it without gliding from the last spot.
  const [instant, setInstant] = useState(true);
  // The item under the highlight, to follow it when the list changes.
  const current = useRef<HTMLElement | null>(null);

  function place(item: HTMLElement, container: HTMLElement) {
    const outer = container.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    setBox({
      x: rect.left - outer.left - pad,
      y: rect.top - outer.top - pad / 2,
      width: rect.width + pad * 2,
      height: rect.height + pad,
    });
  }

  // A list that changes under a still pointer (search results replaced, the field cleared) fires no pointer event:
  // when the highlighted item goes, hide the highlight instead of leaving it on an empty spot; when it moves, follow.
  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const observer = new MutationObserver(() => {
      const item = current.current;
      if (!item) return;
      if (!item.isConnected || !container.contains(item)) {
        current.current = null;
        setShown(false);
        setInstant(true);
      } else place(item, container);
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
    // place reads only pad, a prop that doesn't change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function moveTo(target: EventTarget | null) {
    const container = root.current;
    const item = (target as HTMLElement | null)?.closest<HTMLElement>(items);
    if (!container || !item || !container.contains(item)) return;
    current.current = item;
    setInstant(!shown);
    place(item, container);
    setShown(true);
  }

  function hide() {
    current.current = null;
    setShown(false);
    setInstant(true);
  }

  return (
    <div
      ref={root}
      className="relative"
      onPointerOver={(event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        pointerInside.current = true;
        moveTo(event.target);
      }}
      onPointerLeave={() => {
        pointerInside.current = false;
        hide();
      }}
      onFocus={(event: FocusEvent) => event.target.matches(":focus-visible") && moveTo(event.target)}
      onBlur={(event: FocusEvent) =>
        !pointerInside.current && !root.current?.contains(event.relatedTarget as Node | null) && hide()
      }
    >
      <span
        aria-hidden
        className={cn(
          "hover-glide pointer-events-none absolute top-0 left-0 z-0 bg-ink/[0.045]",
          shown ? "opacity-100" : "opacity-0",
          instant && "hover-glide-instant",
        )}
        style={
          box
            ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.width, height: box.height }
            : { width: 0, height: 0 }
        }
      >
        <span className="hover-glide-corner -top-px -left-px border-t border-l" />
        <span className="hover-glide-corner -top-px -right-px border-t border-r" />
        <span className="hover-glide-corner -bottom-px -left-px border-b border-l" />
        <span className="hover-glide-corner -right-px -bottom-px border-r border-b" />
      </span>
      {/* Content above the highlight; `className` lays it out (grid, padding…). */}
      <div className={cn("relative z-[1]", className)}>{children}</div>
    </div>
  );
}

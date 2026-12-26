"use client";

import { DotsSixVertical } from "@phosphor-icons/react";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

/*
 * A list put in order by dragging each row's grip (⋮⋮), for tools where order matters (merge PDFs, photos to PDF,
 * merge images). The row follows the pointer, and the list reorders as it passes a neighbour's middle, so what you
 * see while dragging is the order you get. The grip also takes ↑ / ↓ from the keyboard, and each move is read out.
 * No library: pointer events work the same for mouse, pen and touch (the grip doesn't scroll the page).
 */

type Drag = { id: string; startY: number; dy: number };

export function SortableList<T extends { id: string }>({
  items,
  name,
  onMove,
  disabled,
  className,
  rowClassName,
  children,
}: {
  items: T[];
  /** What a row is called when read out: its file name. */
  name: (item: T) => string;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
  className?: string;
  rowClassName?: string;
  children: (item: T, index: number) => ReactNode;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  // The drag as pointer events see it; state only drives the render (events can outrun renders).
  const live = useRef<Drag | null>(null);
  const [said, setSaid] = useState("");
  const rows = useRef(new Map<string, HTMLLIElement>());
  // A row moved by keyboard keeps focus on its grip after the list re-renders.
  const refocus = useRef<string | null>(null);
  const sortable = items.length > 1 && !disabled;

  useEffect(() => {
    if (!refocus.current) return;
    rows.current.get(refocus.current)?.querySelector<HTMLButtonElement>("[data-grip]")?.focus();
    refocus.current = null;
  }, [items]);

  function announce(item: T, to: number) {
    setSaid(`${name(item)} moved to ${to + 1} of ${items.length}.`);
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, item: T) {
    if (!sortable || event.button !== 0) return;
    event.preventDefault();
    live.current = { id: item.id, startY: event.clientY, dy: 0 };
    setDrag(live.current);
  }

  // A swap waits for the list to re-render before the next one: two pointer events can arrive in between, and both
  // would otherwise swap from the old order.
  const swapping = useRef(false);
  useEffect(() => {
    swapping.current = false;
  }, [items]);

  function onPointerMove(event: globalThis.PointerEvent) {
    const current = live.current;
    if (!current) return;
    let { startY } = current;
    const dy = event.clientY - startY;
    const index = items.findIndex((item) => item.id === current.id);
    // Past half of the neighbour's height, swap with it, and move the start by that height so the row stays
    // under the pointer.
    const neighbour = dy > 0 ? items[index + 1] : items[index - 1];
    const neighbourRow = neighbour ? rows.current.get(neighbour.id) : undefined;
    if (!swapping.current && neighbour && neighbourRow) {
      const height = neighbourRow.getBoundingClientRect().height;
      if (Math.abs(dy) > height / 2) {
        const to = dy > 0 ? index + 1 : index - 1;
        swapping.current = true;
        onMove(index, to);
        announce(items[index]!, to);
        startY += dy > 0 ? height : -height;
      }
    }
    live.current = { id: current.id, startY, dy: event.clientY - startY };
    setDrag(live.current);
  }

  // Followed on the window, not by pointer capture: a row moving in the list moves its element, which would drop
  // the capture mid-drag.
  const dragId = drag?.id;
  const onWindowMove = useEffectEvent((event: globalThis.PointerEvent) => onPointerMove(event));
  const onWindowEnd = useEffectEvent(() => {
    live.current = null;
    setDrag(null);
  });
  useEffect(() => {
    if (!dragId) return;
    const move = (event: globalThis.PointerEvent) => onWindowMove(event);
    const end = () => onWindowEnd();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [dragId]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, item: T, index: number) {
    if (!sortable) return;
    const to =
      event.key === "ArrowUp"
        ? index - 1
        : event.key === "ArrowDown"
          ? index + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    if (to < 0 || to >= items.length || to === index) return;
    refocus.current = item.id;
    onMove(index, to);
    announce(item, to);
  }

  return (
    <>
      <ol className={className}>
        {items.map((item, index) => {
          const dragging = drag?.id === item.id;
          return (
            <li
              key={item.id}
              ref={(node) => {
                if (node) rows.current.set(item.id, node);
                else rows.current.delete(item.id);
              }}
              className={cn(
                "relative flex items-center gap-2 bg-lp-panel",
                rowClassName,
                dragging && "z-10 shadow-[0_10px_28px_-12px_rgb(0_0_0/0.35)] ring-1 ring-ink/15",
              )}
              style={dragging ? { transform: `translateY(${drag.dy}px)` } : undefined}
            >
              {items.length > 1 ? (
                <button
                  type="button"
                  data-grip
                  disabled={disabled}
                  aria-label={`Reorder ${name(item)}, ${index + 1} of ${items.length}: drag, or use the arrow keys`}
                  title="Drag to reorder"
                  onPointerDown={(event) => onPointerDown(event, item)}
                  onKeyDown={(event) => onKeyDown(event, item, index)}
                  className={cn(
                    "-ml-1 inline-flex h-10 w-7 shrink-0 touch-none items-center justify-center text-ink-muted transition-colors hover:bg-paper hover:text-ink disabled:pointer-events-none disabled:opacity-30",
                    dragging ? "cursor-grabbing text-ink" : "cursor-grab",
                  )}
                >
                  <DotsSixVertical size={18} weight="bold" aria-hidden />
                </button>
              ) : null}
              {children(item, index)}
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </>
  );
}

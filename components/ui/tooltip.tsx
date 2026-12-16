"use client";

import { Tooltip as Primitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * Tooltips for icon buttons: what the button does, and its shortcut if it
 * has one. They open on hover after a short pause (at once when moving
 * along a row of buttons) and on keyboard focus, the same everywhere,
 * unlike the browser's `title`. The button keeps its own aria-label; the
 * tip is its description.
 */

/** Once, near the root: the shared timing (a tip opens 300ms in; the next one along opens at once). */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <Primitive.Provider delayDuration={300} skipDelayDuration={400}>
      {children}
    </Primitive.Provider>
  );
}

export function Tip({
  label,
  shortcut,
  side = "top",
  children,
}: {
  label: ReactNode;
  /** Shown after the label as a keycap, e.g. "⌘B". */
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  /** One element that takes a ref and props: a button, or a Radix trigger with asChild. */
  children: ReactElement;
}) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            "z-[60] flex max-w-64 items-baseline gap-2 bg-ink px-2 py-1 text-xs leading-snug text-paper shadow-float",
            "motion-safe:data-[state=delayed-open]:animate-fade motion-safe:data-[state=instant-open]:animate-fade",
          )}
        >
          <span>{label}</span>
          {shortcut ? <kbd className="shrink-0 font-mono text-[10.5px] text-paper/60">{shortcut}</kbd> : null}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

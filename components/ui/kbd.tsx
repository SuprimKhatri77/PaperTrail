import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** A keycap for keyboard shortcuts. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line-strong bg-surface px-1 font-mono text-[11px] leading-none text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}

import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const tones = {
  default: "border-line-strong bg-surface text-ink-muted",
  /** On a primary (dark) button. */
  inverse: "border-primary-ink/20 bg-primary-ink/10 text-primary-ink/80",
};

/** A keycap for keyboard shortcuts. */
export function Kbd({ tone = "default", className, ...props }: ComponentProps<"kbd"> & { tone?: keyof typeof tones }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-xs border px-1 font-mono text-[11px] leading-none",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

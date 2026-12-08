import { CaretDown } from "@phosphor-icons/react/ssr";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";
import { inputClasses } from "./input";

/** Native select styled like the inputs (keyboard and mobile pickers for free). */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(inputClasses, "appearance-none pr-9", className)} {...props}>
        {children}
      </select>
      <CaretDown
        size={14}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

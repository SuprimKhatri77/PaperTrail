import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * A hairline box with printer's crop marks at the corners, the way a
 * question paper is trimmed. Used for the few blocks that deserve framing.
 */
export function Frame({
  className,
  children,
  ...props
}: ComponentProps<"div">) {
  return (
    <div className={cn("relative border border-line", className)} {...props}>
      <CropMark className="-top-px -left-px" />
      <CropMark className="-top-px -right-px rotate-90" />
      <CropMark className="-right-px -bottom-px rotate-180" />
      <CropMark className="-bottom-px -left-px -rotate-90" />
      {children}
    </div>
  );
}

function CropMark({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute size-2.5 border-t border-l border-ink/70",
        className,
      )}
    />
  );
}

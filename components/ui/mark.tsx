import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Highlighter stroke behind a word or phrase. */
export function Mark({ className, ...props }: ComponentProps<"mark">) {
  return <mark className={cn("mark bg-transparent", className)} {...props} />;
}

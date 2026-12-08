import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const inputClasses =
  "h-10 w-full rounded-md border border-line-strong bg-surface-raised px-3 text-[15px] text-ink shadow-sm " +
  "placeholder:text-ink-muted transition-[border-color,box-shadow] duration-150 ease-out " +
  "hover:border-ink/30 focus-visible:border-ink focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ink/10 " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/15";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClasses, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(inputClasses, "h-auto min-h-24 py-2 leading-relaxed", className)}
      {...props}
    />
  );
}

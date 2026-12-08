import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/*
 * Underlined inputs: no box, only a bottom hairline. On focus an ink line
 * grows over it from the left. Inside a <Field> the label sits where the text
 * goes and floats above when the input is focused or filled (see the
 * `.field` rules in globals.css); placeholders only show while focused there.
 */
export const inputClasses =
  "h-9 w-full rounded-none border-0 border-b border-line-strong bg-transparent px-0 text-sm text-ink outline-none " +
  "bg-[linear-gradient(var(--color-ink),var(--color-ink))] bg-origin-border bg-[position:0_100%] bg-no-repeat bg-[length:0%_2px] " +
  "transition-[background-size,border-color] duration-300 ease-out " +
  "placeholder:text-ink-faint hover:border-ink/40 focus:bg-[length:100%_2px] " +
  "disabled:cursor-not-allowed disabled:opacity-60 " +
  "aria-invalid:border-danger aria-invalid:bg-[linear-gradient(var(--color-danger),var(--color-danger))] " +
  "autofill:shadow-[inset_0_0_0_100px_var(--color-paper)] autofill:[-webkit-text-fill-color:var(--color-ink)]";

export function Input({ className, placeholder = " ", ...props }: ComponentProps<"input">) {
  // A placeholder (even a blank one) lets the floating label tell empty from filled.
  return <input className={cn(inputClasses, className)} placeholder={placeholder} {...props} />;
}

export function Textarea({ className, placeholder = " ", ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(inputClasses, "block h-auto min-h-24 resize-y py-2 leading-relaxed", className)}
      placeholder={placeholder}
      {...props}
    />
  );
}

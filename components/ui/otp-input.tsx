"use client";

import { type Ref, useState } from "react";

import { cn } from "@/lib/utils";

/*
 * A code typed or pasted as one string, shown as one box per digit. One real input sits over the boxes, so
 * pasting the whole code (or a line of the email with the code in it), the phone's "from Messages/Mail" suggestion
 * (autocomplete="one-time-code") and deleting all work as in any text field; only digits are kept.
 */

export function OtpInput({
  id,
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  invalid = false,
  autoFocus = false,
  label,
  ref,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Called once all the digits are in (typed, pasted or filled in by the phone). */
  onComplete?: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  /** The accessible name, when no <label htmlFor> names it. */
  label?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const [focused, setFocused] = useState(false);
  const digits = value.slice(0, length).split("");
  // The box the next digit goes in (the last one once full).
  const at = Math.min(digits.length, length - 1);

  function take(raw: string) {
    const next = raw.replace(/\D/g, "").slice(0, length);
    onChange(next);
    if (next.length === length && next !== value) onComplete?.(next);
  }

  return (
    <div className="relative w-fit">
      <div aria-hidden className="flex gap-2">
        {Array.from({ length }, (_, index) => (
          <span
            key={index}
            className={cn(
              "grid size-11 place-items-center border bg-surface font-mono text-xl text-ink transition-colors sm:size-12",
              invalid ? "border-danger" : "border-line-strong",
              focused && index === at && !disabled && "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]",
              disabled && "opacity-60",
            )}
          >
            {digits[index] ?? (focused && index === at ? <span className="h-5 w-px animate-pulse bg-ink" /> : "")}
          </span>
        ))}
      </div>
      <input
        ref={ref}
        id={id}
        value={value}
        onChange={(event) => take(event.target.value)}
        onPaste={(event) => {
          event.preventDefault();
          take(event.clipboardData.getData("text"));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-label={label}
        aria-invalid={invalid || undefined}
        spellCheck={false}
        className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}

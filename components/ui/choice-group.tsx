import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Choice<Value extends string> = { value: Value; label: string; hint?: ReactNode };

/**
 * A few options side by side as radio buttons: a round dot, the label and an
 * optional hint under it. No boxes (the forms' inputs have none either).
 * Native radios underneath, so it submits with the form and arrow keys move
 * between options. Pass `value` + `onChange` to control it, or `defaultValue`.
 */
export function ChoiceGroup<Value extends string>({
  name,
  legend,
  options,
  value,
  defaultValue,
  onChange,
  size = "md",
  columns,
  className,
}: {
  name: string;
  legend: string;
  options: Choice<Value>[];
  value?: Value;
  defaultValue?: Value;
  onChange?: (value: Value) => void;
  /** "sm": labels only, no hints. */
  size?: "sm" | "md";
  /** Lay the options on a grid so the dots line up in columns, for longer lists. */
  columns?: 2;
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-3 text-xs text-ink-muted">{legend}</legend>
      <div className={cn(columns ? "grid grid-cols-2 gap-x-6 gap-y-3" : "flex flex-wrap gap-x-8 gap-y-3")}>
        {options.map((option) => (
          <label key={option.value} className="group flex min-w-0 cursor-pointer items-start gap-2.5">
            <input
              type="radio"
              name={name}
              value={option.value}
              className="peer sr-only"
              {...(value !== undefined
                ? { checked: value === option.value, onChange: () => onChange?.(option.value) }
                : { defaultChecked: defaultValue === option.value, onChange: () => onChange?.(option.value) })}
            />
            <span
              aria-hidden
              className={cn(
                "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-line-strong bg-paper transition-colors duration-150",
                "group-hover:border-ink/50 peer-checked:border-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ink/15",
                "after:size-2 after:scale-0 after:rounded-full after:bg-ink after:transition-transform after:duration-150 peer-checked:after:scale-100",
              )}
            />
            <span className="min-w-0">
              <span className="block text-sm text-ink-soft transition-colors group-hover:text-ink group-has-checked:font-medium group-has-checked:text-ink">
                {option.label}
              </span>
              {option.hint && size === "md" ? (
                <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">{option.hint}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

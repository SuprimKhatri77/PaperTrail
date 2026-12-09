import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Choice<Value extends string> = { value: Value; label: string; hint?: ReactNode };

/**
 * A few options shown side by side as tiles, one picked. Native radios
 * underneath, so it submits with the form and arrow keys move between tiles.
 * Pass `value` + `onChange` to control it, or `defaultValue`.
 */
export function ChoiceGroup<Value extends string>({
  name,
  legend,
  options,
  value,
  defaultValue,
  onChange,
  size = "md",
  className,
}: {
  name: string;
  legend: string;
  options: Choice<Value>[];
  value?: Value;
  defaultValue?: Value;
  onChange?: (value: Value) => void;
  /** "sm": one-line tiles. */
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-2 text-xs text-ink-muted">{legend}</legend>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 4)}, minmax(0, 1fr))` }}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "group relative min-w-0 cursor-pointer border border-line-strong bg-paper transition-[border-color,background-color] duration-150",
              "hover:border-ink/40 has-checked:border-ink has-checked:bg-surface has-focus-visible:ring-3 has-focus-visible:ring-ink/10",
              size === "sm" ? "px-3 py-2" : "px-3.5 py-3",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              className="sr-only"
              {...(value !== undefined
                ? { checked: value === option.value, onChange: () => onChange?.(option.value) }
                : { defaultChecked: defaultValue === option.value, onChange: () => onChange?.(option.value) })}
            />
            <span
              aria-hidden
              className="absolute top-2.5 right-2.5 size-2 border border-line-strong transition-colors group-has-checked:border-ink group-has-checked:bg-ink"
            />
            <span className="block truncate pr-4 text-sm font-medium text-ink">{option.label}</span>
            {option.hint && size === "md" ? (
              <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">{option.hint}</span>
            ) : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

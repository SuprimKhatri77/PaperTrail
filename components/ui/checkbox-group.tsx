import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type CheckboxOption = { name: string; label: string; defaultChecked?: boolean; hint?: ReactNode };

/**
 * A set of checkboxes in the look of ChoiceGroup: a square box, the label and
 * an optional hint. Native checkboxes underneath, so they submit with the form
 * (each under its own `name`, with value "on").
 */
export function CheckboxGroup({
  legend,
  options,
  className,
}: {
  legend: string;
  options: CheckboxOption[];
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-3 text-xs text-ink-muted">{legend}</legend>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        {options.map((option) => (
          <label key={option.name} className="group flex min-w-0 cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              name={option.name}
              value="on"
              defaultChecked={option.defaultChecked}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className={cn(
                "mt-0.5 grid size-4 shrink-0 place-items-center border border-line-strong bg-paper transition-colors duration-150",
                "group-hover:border-ink/50 peer-checked:border-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ink/15",
                "after:size-2 after:scale-0 after:bg-ink after:transition-transform after:duration-150 peer-checked:after:scale-100",
              )}
            />
            <span className="min-w-0">
              <span className="block text-sm text-ink-soft transition-colors group-hover:text-ink group-has-checked:font-medium group-has-checked:text-ink">
                {option.label}
              </span>
              {option.hint ? (
                <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">{option.hint}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

import { type ComponentProps, type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

/**
 * Ids for one form's fields, unique on the page: `ids("name")`. Next keeps
 * recently visited pages mounted but hidden, so fixed ids like "name" would
 * repeat and a label could point at a hidden page's input.
 */
export function useFieldIds() {
  const prefix = useId();
  return (name: string) => `${prefix}${name}`;
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium text-ink", className)} {...props} />;
}

/**
 * A floating-label field: the label rests where the text goes and glides up
 * when the input is focused or has a value. Selects, pickers and anything
 * without a text input keep it up. A hint or an error shows below.
 * The motion lives in globals.css (`.field`), driven by :placeholder-shown.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  action,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  /** Small link or button on the right of the label row, e.g. "Forgot password?" */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <div className="field">
        {children}
        <label htmlFor={htmlFor} className="field-label">
          {label}
        </label>
        {action ? <div className="absolute top-0 right-0 text-xs leading-4">{action}</div> : null}
      </div>
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

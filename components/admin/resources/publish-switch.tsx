"use client";

import { cn } from "@/lib/utils";

/** "Publish now" or "Save as a draft", for the upload forms' aside. */
export function PublishSwitch({
  publish,
  onChange,
  disabled,
  count = 1,
}: {
  publish: boolean;
  onChange: (publish: boolean) => void;
  disabled?: boolean;
  /** How many it applies to, for the wording. */
  count?: number;
}) {
  return (
    <label className={cn("flex items-start gap-3", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
      <input
        type="checkbox"
        role="switch"
        checked={publish}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "relative mt-0.5 h-4 w-7 shrink-0 border transition-colors duration-200 peer-focus-visible:ring-3 peer-focus-visible:ring-ink/10",
          publish ? "border-ink bg-ink" : "border-line-strong bg-paper",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] size-2.5 transition-[left,background-color] duration-200 ease-out",
            publish ? "left-[14px] bg-paper" : "left-[2px] bg-ink-muted",
          )}
        />
      </span>
      <span className="text-[13px] leading-snug">
        <span className="block text-ink">
          {publish ? "Publish now" : count > 1 ? "Save as drafts" : "Save as a draft"}
        </span>
        <span className="mt-0.5 block text-xs text-ink-muted">
          {publish
            ? "Students can see it right away."
            : `Only admins can see ${count > 1 ? "them" : "it"} until you publish.`}
        </span>
      </span>
    </label>
  );
}

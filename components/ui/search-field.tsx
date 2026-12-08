"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

/** Langfuse-style search field for table toolbars: 32px high, mono text. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  name,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  /** Form field name, when the box sits in a form. */
  name?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // Underlined like the form inputs: a hairline, and an ink line that grows in on focus.
        "flex h-8 w-full max-w-sm min-w-0 items-stretch border-b border-line-strong transition-[background-size,border-color] duration-300 ease-out",
        "bg-[linear-gradient(var(--color-ink),var(--color-ink))] bg-origin-border bg-[position:0_100%] bg-no-repeat bg-[length:0%_2px]",
        "hover:border-ink/40 focus-within:bg-[length:100%_2px]",
        className,
      )}
    >
      <span className="flex shrink-0 items-center pr-2 text-ink-faint" aria-hidden>
        <MagnifyingGlass size={14} />
      </span>
      <input
        type="search"
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            onChange("");
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        className="min-w-0 flex-1 appearance-none bg-transparent pr-2 font-mono text-xs text-ink outline-none placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="flex shrink-0 items-center pl-2 text-ink-faint hover:text-ink"
        >
          <X size={12} />
        </button>
      ) : null}
    </div>
  );
}

"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { type ReactNode, useRef, useState } from "react";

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
        "flex h-8 w-full max-w-sm min-w-0 items-stretch overflow-hidden rounded-md border border-line-strong bg-paper",
        "focus-within:border-ink/40 focus-within:ring-3 focus-within:ring-ink/10",
        className,
      )}
    >
      <span className="flex aspect-square shrink-0 items-center justify-center text-ink-faint" aria-hidden>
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
          className="flex aspect-square shrink-0 items-center justify-center text-ink-faint hover:bg-sunken hover:text-ink"
        >
          <X size={12} />
        </button>
      ) : null}
    </div>
  );
}

/**
 * A toolbar with a search box above a server-rendered table, and a footer with
 * the row count. Typing hides rows whose `data-search` text doesn't contain
 * every word; group bands hide with their rows. Without JavaScript the full
 * table shows and the box does nothing.
 */
export function FilterTable({
  total,
  noun,
  placeholder,
  actions,
  children,
}: {
  total: number;
  /** ["subject", "subjects"] */
  noun: [string, string];
  placeholder: string;
  /** Extra controls on the right of the toolbar. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(total);

  function filter(value: string) {
    setQuery(value);
    const words = value.toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    root.current?.querySelectorAll("tbody").forEach((body) => {
      const rows = body.querySelectorAll<HTMLTableRowElement>("tr[data-search]");
      let visible = 0;
      rows.forEach((row) => {
        const text = row.dataset.search ?? "";
        const hit = words.every((word) => text.includes(word));
        row.hidden = !hit;
        if (hit) visible += 1;
      });
      count += visible;
      // Bands and "nothing here" rows go when a filter empties their group.
      body.querySelectorAll<HTMLTableRowElement>("tr:not([data-search])").forEach((row) => {
        row.hidden = words.length > 0 && visible === 0;
      });
    });
    setShown(count);
  }

  const [one, many] = noun;
  return (
    <div ref={root}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <SearchField value={query} onChange={filter} placeholder={placeholder} label={`Filter ${many}`} />
        {actions ? <div className="ml-auto flex items-center gap-2">{actions}</div> : null}
      </div>
      {children}
      {query && shown === 0 ? (
        <p className="border-b border-line px-4 py-10 text-center text-sm text-ink-muted">
          No {many} match “{query.trim()}”
        </p>
      ) : null}
      <div className="flex h-10 items-center justify-between gap-4 border-t border-line px-4 text-xs text-ink-muted">
        <span className="tabular" role="status">
          {query ? `${shown} of ${total} ${total === 1 ? one : many}` : `${total} ${total === 1 ? one : many}`}
        </span>
      </div>
    </div>
  );
}

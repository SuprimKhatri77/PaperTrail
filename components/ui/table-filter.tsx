"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { type ReactNode, useRef, useState } from "react";

import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown-select";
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

export type TableFilter = {
  /** Rows carry their value in `data-f-<key>` ("a|b" when a row has several). */
  key: string;
  label: string;
  allLabel: string;
  options: DropdownOption[];
};

/**
 * A toolbar with a search box (and optional dropdown filters) above a
 * server-rendered table. Typing hides rows whose `data-search` text doesn't
 * contain every word, and a dropdown hides rows whose `data-f-<key>` differs;
 * group bands hide with their rows. While anything filters, the toolbar shows
 * "3 of 8 programs". Without JavaScript the full table shows.
 */
export function FilterTable({
  total,
  noun,
  placeholder,
  filters = [],
  actions,
  children,
}: {
  total: number;
  /** ["subject", "subjects"] */
  noun: [string, string];
  placeholder: string;
  filters?: TableFilter[];
  /** Extra controls on the right of the toolbar. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [shown, setShown] = useState(total);

  function apply(nextQuery: string, nextPicked: Record<string, string>) {
    setQuery(nextQuery);
    setPicked(nextPicked);
    const words = nextQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const chosen = Object.entries(nextPicked).filter(([, value]) => value);
    const active = words.length > 0 || chosen.length > 0;
    let count = 0;
    root.current?.querySelectorAll("tbody").forEach((body) => {
      const rows = body.querySelectorAll<HTMLTableRowElement>("tr[data-search]");
      let visible = 0;
      rows.forEach((row) => {
        const text = row.dataset.search ?? "";
        const hit =
          words.every((word) => text.includes(word)) &&
          chosen.every(([key, value]) => (row.getAttribute(`data-f-${key}`) ?? "").split("|").includes(value));
        row.hidden = !hit;
        if (hit) visible += 1;
      });
      count += visible;
      // Bands and "nothing here" rows go when a filter empties their group.
      body.querySelectorAll<HTMLTableRowElement>("tr:not([data-search])").forEach((row) => {
        row.hidden = active && visible === 0;
      });
    });
    setShown(count);
  }

  const [, many] = noun;
  const filtering = query.trim() !== "" || Object.values(picked).some(Boolean);
  return (
    <div ref={root}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <SearchField
          value={query}
          onChange={(value) => apply(value, picked)}
          placeholder={placeholder}
          label={`Filter ${many}`}
          className="sm:w-72 sm:flex-none"
        />
        {filters.map((filter) => (
          <DropdownSelect
            key={filter.key}
            label={filter.label}
            allLabel={filter.allLabel}
            options={filter.options}
            value={picked[filter.key] ?? ""}
            onValueChange={(value) => apply(query, { ...picked, [filter.key]: value })}
          />
        ))}
        {filtering ? (
          <button
            type="button"
            onClick={() => apply("", {})}
            className="px-1 text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
          >
            Clear
          </button>
        ) : null}
        <span className="tabular ml-auto font-mono text-[11px] text-ink-muted" role="status">
          {filtering ? `${shown} of ${total} ${many}` : ""}
        </span>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      {children}
      {filtering && shown === 0 ? (
        <p className="border-b border-line px-4 py-10 text-center text-sm text-ink-muted">No {many} match these filters</p>
      ) : null}
    </div>
  );
}

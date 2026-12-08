"use client";

import { CaretDown } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState, useTransition } from "react";

import { Spinner } from "@/components/ui/spinner";
import { SearchField } from "@/components/ui/table-filter";
import {
  type ExploreFilters,
  exploreHref,
  formatWhere,
  hasActiveFilters,
  parseExploreParams,
  papersHref,
} from "@/lib/catalog/explore";
import { cn } from "@/lib/utils";

export type PlaceGroup = { label: string; options: { value: string; label: string }[] };

/**
 * Filter toolbar for /papers. Filters live in the URL: changing one navigates
 * (in a transition, so the current table stays up, dimmed, until the new one
 * arrives). The search box applies after a short pause. Without JavaScript the
 * form submits as a plain GET when Enter is pressed.
 */
export function PapersExplorer({
  filters,
  places,
  years,
  children,
}: {
  filters: ExploreFilters;
  places: PlaceGroup[];
  years: number[];
  /** The server-rendered table. */
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // The box keeps what was typed. It follows the URL only when the URL's query
  // changes from elsewhere (back button, "Clear filters"), not when a search
  // sent from here lands while the user has typed on.
  const [text, setText] = useState(filters.q);
  const [urlQuery, setUrlQuery] = useState(filters.q);
  const [sent, setSent] = useState(filters.q);
  if (urlQuery !== filters.q) {
    setUrlQuery(filters.q);
    if (filters.q !== sent) {
      setSent(filters.q);
      setText(filters.q);
    }
  }

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Starts from the URL as it is now, not the filters of the render that
  // scheduled the call: a sort link clicked while a search waits must stick.
  function go(change: Partial<ExploreFilters>) {
    clearTimeout(timer.current);
    const current = parseExploreParams(Object.fromEntries(new URLSearchParams(window.location.search)));
    const next = { ...current, q: text.trim().slice(0, 100), ...change, page: 1 };
    setSent(next.q);
    startTransition(() => router.push(exploreHref(next), { scroll: false }));
  }

  function search(value: string) {
    setText(value);
    clearTimeout(timer.current);
    const q = value.trim().slice(0, 100);
    timer.current = setTimeout(() => {
      if (q !== (new URLSearchParams(window.location.search).get("q")?.trim() ?? "")) go({ q });
    }, 300);
  }

  return (
    <div>
      <form
        action={papersHref}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const params = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
          go(parseExploreParams(params));
        }}
        className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2"
      >
        <SearchField
          name="q"
          value={text}
          onChange={search}
          placeholder="Search title, subject or code"
          label="Search papers and notes"
          className="sm:w-72 sm:flex-none"
        />
        <FilterSelect
          name="kind"
          label="Kind"
          value={filters.kind ?? ""}
          onChange={(value) => go({ kind: value === "paper" || value === "note" ? value : null })}
        >
          <option value="">All kinds</option>
          <option value="paper">Papers</option>
          <option value="note">Notes</option>
        </FilterSelect>
        <FilterSelect
          name="where"
          label="University, program or class"
          value={filters.where ? formatWhere(filters.where) : ""}
          onChange={(value) => go({ where: parseExploreParams({ where: value }).where })}
          className="max-w-56"
        >
          <option value="">Anywhere</option>
          {places.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </FilterSelect>
        <FilterSelect
          name="year"
          label="Year"
          value={filters.year ? String(filters.year) : ""}
          onChange={(value) => go({ year: parseExploreParams({ year: value }).year })}
        >
          <option value="">Any year</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </FilterSelect>
        {filters.sort !== "added" ? <input type="hidden" name="sort" value={filters.sort} /> : null}
        {hasActiveFilters(filters) ? (
          <Link
            href={exploreHref(filters, { q: "", kind: null, where: null, year: null, page: 1 })}
            scroll={false}
            className="inline-flex h-8 items-center rounded-md px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            Clear filters
          </Link>
        ) : null}
        {pending ? (
          <span role="status" className="ml-auto flex items-center gap-1.5 text-xs text-ink-muted">
            <Spinner className="size-3.5" />
            Loading
          </span>
        ) : null}
      </form>
      <div aria-busy={pending} className={cn("transition-opacity duration-150", pending && "opacity-60")}>
        {children}
      </div>
    </div>
  );
}

/** Compact native select for the toolbar; outlined darker when it filters something. */
function FilterSelect({
  label,
  value,
  onChange,
  className,
  children,
  ...props
}: Omit<ComponentProps<"select">, "onChange"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-8 w-full appearance-none truncate rounded-md border bg-paper pr-7 pl-2.5 text-xs transition-colors",
          "hover:bg-sunken focus-visible:border-ink/40 focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:outline-none",
          value ? "border-ink/30 font-medium text-ink" : "border-line-strong text-ink-soft",
        )}
        {...props}
      >
        {children}
      </select>
      <CaretDown
        size={12}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

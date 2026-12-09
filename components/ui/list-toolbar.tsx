"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { type DropdownGroup, type DropdownOption, DropdownSelect } from "@/components/ui/dropdown-select";
import { SearchField } from "@/components/ui/search-field";
import { SearchSelect } from "@/components/ui/search-select";
import type { FilterSource } from "@/lib/admin/queries";
import { listHref, type SearchParams } from "@/lib/list-params";
import { useDebouncedCallback } from "@/lib/use-debounce";
import { cn } from "@/lib/utils";

export type ListFilter = {
  /** The query parameter it sets, e.g. "status". */
  key: string;
  label: string;
  allLabel: string;
  options?: DropdownOption[];
  groups?: DropdownGroup[];
  /** For long lists (admin only): search the options on the server, 20 at a time, instead of listing them here. */
  source?: FilterSource;
  /** With `source`: the current value's label. */
  selectedLabel?: string | null;
};

/**
 * Search box and dropdown filters above a server-paginated list. Everything
 * lives in the URL: typing updates ?q once you pause (debounced, so the
 * server isn't asked per keystroke), a filter applies at once, and either
 * goes back to page 1. The server renders the matching page; while it loads
 * a line runs along the bottom of the toolbar. `params` are the page's
 * current search params, already read on the server.
 */
export function ListToolbar({
  params,
  total,
  noun,
  placeholder,
  filters = [],
  actions,
  className,
}: {
  params: SearchParams;
  total: number;
  /** ["paper", "papers"] */
  noun: [string, string];
  placeholder: string;
  filters?: ListFilter[];
  actions?: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const current = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };

  // The box follows the URL when something else changed it (back button,
  // "Clear"), but not when the URL catches up with a search sent from here:
  // that would overwrite whatever was typed while the page loaded.
  const [query, setQuery] = useState(current("q"));
  const [urlQuery, setUrlQuery] = useState(current("q"));
  const [sent, setSent] = useState(current("q"));
  if (current("q") !== urlQuery) {
    setUrlQuery(current("q"));
    if (current("q") !== sent) {
      setSent(current("q"));
      setQuery(current("q"));
    }
  }

  function go(change: Record<string, string | null>) {
    if ("q" in change) setSent(change.q ?? "");
    startTransition(() => {
      router.replace(listHref(pathname, params, { ...change, page: null }) as Route, { scroll: false });
    });
  }
  const search = useDebouncedCallback((value: string) => go({ q: value.trim() || null }), 300);

  const active = Boolean(current("q")) || filters.some((filter) => current(filter.key));
  const [one, many] = noun;
  return (
    <div
      className={cn("relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5", className)}
      aria-busy={pending || undefined}
    >
      <SearchField
        value={query}
        onChange={(value) => {
          setQuery(value);
          search.run(value);
        }}
        placeholder={placeholder}
        label={`Search ${many}`}
        className="sm:w-72 sm:flex-none"
      />
      {filters.map((filter) =>
        filter.source ? (
          <SearchSelect
            key={filter.key}
            label={filter.label}
            allLabel={filter.allLabel}
            endpoint={`/api/admin/options?source=${filter.source}`}
            selectedLabel={filter.selectedLabel}
            value={current(filter.key)}
            onValueChange={(value) => go({ [filter.key]: value || null })}
          />
        ) : (
          <DropdownSelect
            key={filter.key}
            label={filter.label}
            allLabel={filter.allLabel}
            options={filter.options}
            groups={filter.groups}
            value={current(filter.key)}
            onValueChange={(value) => go({ [filter.key]: value || null })}
          />
        ),
      )}
      {active ? (
        <button
          type="button"
          onClick={() => {
            search.cancel();
            setQuery("");
            go(Object.fromEntries([["q", null], ...filters.map((filter) => [filter.key, null])]));
          }}
          className="px-1 text-xs text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
        >
          Clear
        </button>
      ) : null}
      <span className="tabular ml-auto font-mono text-[11px] text-ink-muted" role="status">
        {total.toLocaleString("en")} {total === 1 ? one : many}
      </span>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      {/* Loading line while the next page renders on the server. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left bg-ink transition-[transform,opacity] ease-out",
          pending ? "scale-x-75 opacity-100 duration-[1200ms]" : "scale-x-0 opacity-0 duration-200",
        )}
      />
    </div>
  );
}

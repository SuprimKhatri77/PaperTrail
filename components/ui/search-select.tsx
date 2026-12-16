"use client";

import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Popover } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";

import { filterTriggerClasses } from "@/components/ui/dropdown-select";
import { Spinner } from "@/components/ui/spinner";
import type { FilterOption, FilterOptionsPage } from "@/lib/list-params";
import { useDebouncedCallback } from "@/lib/use-debounce";
import { cn } from "@/lib/utils";

/** GET <endpoint>?q=…&page=… (the endpoint may carry its own parameters). */
async function fetchOptions(endpoint: string, q: string, page: number): Promise<FilterOptionsPage> {
  const url = new URL(endpoint, window.location.origin);
  url.searchParams.set("page", String(page));
  if (q) url.searchParams.set("q", q);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Options failed (${response.status})`);
  return response.json();
}

/**
 * A toolbar filter for a long list of choices (programs, universities,
 * classes, places). It looks like DropdownSelect when closed; open, it has a
 * search box and asks `endpoint` for 20 options at a time (a
 * FilterOptionsPage), loading more as you scroll, so the page never ships
 * the whole catalog. Arrow keys move, Enter picks, Escape closes. "" means
 * no filter. With `name`, the value also submits with the surrounding form.
 */
export function SearchSelect({
  label,
  allLabel,
  endpoint,
  name,
  value,
  selectedLabel,
  onValueChange,
  className,
}: {
  label: string;
  allLabel: string;
  /** e.g. "/api/admin/options?source=programs". */
  endpoint: string;
  name?: string;
  value: string;
  /** The current value's label, read on the server. */
  selectedLabel?: string | null;
  onValueChange: (value: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const sentinelRef = useRef<HTMLLIElement>(null);
  const search = useDebouncedCallback((next: string) => setQuery(next.trim()), 250);

  const options = useInfiniteQuery({
    queryKey: ["filter-options", endpoint, query],
    queryFn: ({ pageParam }) => fetchOptions(endpoint, query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage,
    enabled: open,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError, isPlaceholderData } = options;
  // Auto-load only for the current search, and never straight after a failed page (Retry does that).
  const canLoadMore = open && hasNextPage && !isPlaceholderData && !isFetchNextPageError;

  // "All …" first, then the options loaded so far.
  const items: FilterOption[] = [
    { value: "", label: allLabel, detail: null },
    ...(options.data?.pages.flatMap((page) => page.options) ?? []),
  ];
  const optionId = (index: number) => `${listId}-${index}`;

  // Load the next page when the end of the list scrolls into view.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!canLoadMore || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { root: listRef.current, rootMargin: "80px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore, isFetchingNextPage, fetchNextPage, items.length]);

  function pick(next: string) {
    setOpen(false);
    if (next !== value) onValueChange(next);
  }

  function move(to: number) {
    const index = Math.max(0, Math.min(items.length - 1, to));
    setActive(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          search.cancel();
          setText("");
          setQuery("");
          setActive(0);
        }
      }}
    >
      {name ? <input type="hidden" name={name} value={value} /> : null}
      {/* Named by its visible text ("Where Anywhere"); the space only separates the words for screen readers. */}
      <Popover.Trigger className={filterTriggerClasses(Boolean(value), className)}>
        <span className="shrink-0 font-mono text-[11px] text-ink-muted">{label}</span>{" "}
        <span className="min-w-0 truncate font-medium">{value ? (selectedLabel ?? "Selected") : allLabel}</span>
        <CaretDown
          size={11}
          aria-hidden
          className="shrink-0 text-ink-muted transition-transform duration-200 group-data-[state=open]:-rotate-180"
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={12}
          className="z-50 flex w-72 max-w-[calc(100vw-24px)] flex-col border border-line bg-surface shadow-float data-[state=open]:animate-[nav-in_160ms_var(--ease-out)]"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).querySelector("input")?.focus();
          }}
        >
          <div className="flex h-9 items-center gap-2 border-b border-line px-2.5">
            <MagnifyingGlass size={13} className="shrink-0 text-ink-faint" aria-hidden />
            <input
              type="text"
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={optionId(active)}
              aria-autocomplete="list"
              aria-label={`Search ${label.toLowerCase()}`}
              placeholder={`Search ${label.toLowerCase()}…`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setActive(0);
                search.run(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  move(active + 1);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  move(active - 1);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const item = items[active];
                  if (item) pick(item.value);
                }
              }}
              className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-faint sm:text-[13px]"
            />
            {options.isFetching && !isFetchingNextPage ? <Spinner className="size-3 text-ink-muted" /> : null}
          </div>
          <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1">
            {items.map((item, index) => {
              const selected = item.value === value;
              return (
                <li
                  key={item.value || "__all"}
                  id={optionId(index)}
                  role="option"
                  aria-selected={selected}
                  data-active={index === active || undefined}
                  onMouseMove={() => setActive(index)}
                  onClick={() => pick(item.value)}
                  className={cn(
                    "relative flex h-8 cursor-default items-center gap-2 pr-8 pl-2.5 text-[13px] text-ink-soft select-none",
                    "data-[active]:bg-sunken data-[active]:text-ink",
                    selected && "font-medium text-ink",
                    index === 0 &&
                      items.length > 1 &&
                      "mb-1 after:absolute after:inset-x-1 after:-bottom-[3px] after:h-px after:bg-line",
                  )}
                >
                  <span className="min-w-0 truncate">{item.label}</span>
                  {item.detail ? (
                    <span className="ml-auto shrink-0 truncate font-mono text-[10.5px] text-ink-muted">
                      {item.detail}
                    </span>
                  ) : null}
                  {selected ? <Check size={12} weight="bold" aria-hidden className="absolute right-2.5" /> : null}
                </li>
              );
            })}
            {hasNextPage ? (
              <li ref={sentinelRef} role="presentation" aria-hidden className="flex h-8 items-center justify-center">
                {isFetchingNextPage ? <Spinner className="size-3 text-ink-muted" /> : null}
              </li>
            ) : null}
          </ul>
          <div role="status" aria-live="polite">
            {options.isPending ? (
              <div aria-hidden className="grid gap-1 px-2 pb-2">
                {[0, 1, 2, 3].map((row) => (
                  <span key={row} className="skeleton block h-6" />
                ))}
              </div>
            ) : options.isError ? (
              <div className="flex items-center justify-between gap-2 border-t border-line px-2.5 py-2 text-xs text-ink-muted">
                Could not load {isFetchNextPageError ? "more" : "the options"}.
                <button
                  type="button"
                  onClick={() => void (isFetchNextPageError ? fetchNextPage() : options.refetch())}
                  className="text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
                >
                  Retry
                </button>
              </div>
            ) : items.length === 1 ? (
              <p className="px-2.5 pb-2 text-xs text-ink-muted">
                {query ? `Nothing matches “${query}”.` : "Nothing to pick yet."}
              </p>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

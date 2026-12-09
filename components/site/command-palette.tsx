"use client";

import { Books, Buildings, Files, FilePdf, GraduationCap, House, ListBullets, MagnifyingGlass, Notebook } from "@phosphor-icons/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import type { SearchHits } from "@/lib/catalog/search-results";
import { cn } from "@/lib/utils";

const examples = ["bca semester 1", "microprocessor", "2024 fall"];

// "Go to" items shown before anything is typed, like Langfuse's palette.
const pages = [
  { href: "/papers", label: "Papers and notes", Icon: Files },
  { href: "/universities", label: "Universities", Icon: Buildings },
  { href: "/classes", label: "School classes", Icon: GraduationCap },
  { href: "/overview", label: "Overview", Icon: House },
];

async function fetchHits(q: string, signal: AbortSignal): Promise<SearchHits> {
  const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Search failed. Try again.");
  }
  return response.json();
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

const itemClasses =
  "flex h-9 cursor-default items-center gap-2.5 rounded-md px-2 text-[13px] text-ink " +
  "data-[selected=true]:bg-sunken";

const groupClasses =
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 " +
  "[&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-muted";

function plural(value: number, one: string, many: string) {
  return `${value} ${value === 1 ? one : many}`;
}

const PaletteContext = createContext<(() => void) | null>(null);

/**
 * Mounts the command palette once for the app and registers the global
 * shortcuts (Cmd/Ctrl+K and "/"). Search buttons inside open it.
 */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openPalette = useCallback(() => setOpen(true), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.defaultPrevented &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <PaletteContext.Provider value={openPalette}>
      {children}
      {open ? <Palette open={open} onOpenChange={setOpen} /> : null}
    </PaletteContext.Provider>
  );
}

/** Opens the palette from anywhere inside a PaletteProvider (null outside one). */
export function useOpenPalette() {
  return useContext(PaletteContext);
}

/**
 * Opens the palette. A real link to /search, so it works without JavaScript
 * (or outside a PaletteProvider).
 */
export function SearchButton({ className }: { className?: string }) {
  const openPalette = useContext(PaletteContext);
  return (
    <a
      href="/search"
      aria-label="Search papers and notes"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={(event) => {
        if (!openPalette) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        openPalette();
      }}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md border border-line bg-surface-raised px-2 text-[13px] text-ink-muted shadow-sm transition-colors hover:bg-sunken hover:text-ink",
        className,
      )}
    >
      <MagnifyingGlass size={14} aria-hidden />
      <span>Search</span>
      <Kbd className="ml-auto">⌘K</Kbd>
    </a>
  );
}

function Palette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQ(input.trim()), 150);
    return () => clearTimeout(timer);
  }, [input]);

  const { data, error, isFetching } = useQuery({
    queryKey: ["search", q],
    queryFn: ({ signal }) => fetchHits(q, signal),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const go = useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href as Route);
    },
    [onOpenChange, router],
  );

  const typed = input.trim();
  const hasQuery = typed.length > 0;
  const pending = hasQuery && (q !== typed || isFetching);
  const subjects = hasQuery ? (data?.subjects ?? []) : [];
  const resources = hasQuery ? (data?.resources ?? []) : [];
  const noResults = hasQuery && !pending && !error && !subjects.length && !resources.length;
  const searchHref = `/search?q=${encodeURIComponent(typed)}`;

  // Highlight the top result when results change, not the "Search for" row
  // that was the only item while the request was in flight.
  const firstValue = !hasQuery
    ? `page-${pages[0].href}`
    : subjects[0]
      ? `subject-${subjects[0].id}`
      : resources[0]
        ? `resource-${resources[0].id}`
        : "search-all";
  const [selected, setSelected] = useState(firstValue);
  const [selectedFor, setSelectedFor] = useState(firstValue);
  if (selectedFor !== firstValue) {
    setSelectedFor(firstValue);
    setSelected(firstValue);
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Search papers and notes"
      shouldFilter={false}
      value={selected}
      onValueChange={setSelected}
      loop
      overlayClassName="fixed inset-0 z-50 animate-fade bg-black/25 dark:bg-black/50"
      contentClassName="fixed top-[15vh] left-1/2 z-50 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-paper shadow-float focus:outline-none"
    >
      <Dialog.Title className="sr-only">Search papers and notes</Dialog.Title>
      <Dialog.Description className="sr-only">
        Type a subject, course code or year. Use the arrow keys to move through results.
      </Dialog.Description>

      <div className="flex h-11 items-center gap-2.5 border-b border-line px-3">
        <MagnifyingGlass size={15} className="shrink-0 text-ink-muted" aria-hidden />
        <Command.Input
          value={input}
          onValueChange={setInput}
          placeholder="Search subjects, papers and notes"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
        />
        {pending ? (
          <span role="status" className="shrink-0 text-ink-muted">
            <Spinner />
            <span className="sr-only">Searching</span>
          </span>
        ) : null}
      </div>

      <Command.List className="max-h-[min(24rem,60vh)] overflow-y-auto overscroll-contain p-1.5">
        {!hasQuery ? (
          <>
            <Command.Group heading="Go to" className={groupClasses}>
              {pages.map(({ href, label, Icon }) => (
                <Command.Item key={href} value={`page-${href}`} onSelect={() => go(href)} className={itemClasses}>
                  <Icon size={15} className="shrink-0 text-ink-muted" aria-hidden />
                  <span className="min-w-0 truncate">{label}</span>
                </Command.Item>
              ))}
            </Command.Group>
            <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-line px-2 pt-3 pb-2">
              <span className="text-xs text-ink-muted">Try</span>
              {examples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setInput(example)}
                  className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                >
                  {example}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {error ? (
          <p role="alert" className="px-3 py-4 text-sm text-danger">
            {error.message}
          </p>
        ) : null}

        {noResults ? (
          <p className="px-3 py-4 text-[13px] text-ink-muted">No matches for “{typed}”</p>
        ) : null}

        {subjects.length ? (
          <Command.Group heading="Subjects" className={groupClasses}>
            {subjects.map((subject) => (
              <Command.Item
                key={subject.id}
                value={`subject-${subject.id}`}
                onSelect={() => go(subject.href)}
                className={itemClasses}
              >
                <Books size={15} className="shrink-0 text-ink-muted" aria-hidden />
                <span className="flex min-w-0 shrink items-baseline gap-2">
                  <span className="truncate font-medium">{subject.name}</span>
                  {subject.code ? (
                    <span className="shrink-0 font-mono text-xs text-ink-muted">{subject.code}</span>
                  ) : null}
                </span>
                <Line>
                  {[subject.context, `${plural(subject.paperCount, "paper", "papers")} · ${plural(subject.noteCount, "note", "notes")}`]
                    .filter(Boolean)
                    .join(" · ")}
                </Line>
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}

        {resources.length ? (
          <Command.Group heading="Papers and notes" className={groupClasses}>
            {resources.map((resource) => {
              const Icon = resource.kind === "note" ? Notebook : resource.kind === "syllabus" ? ListBullets : FilePdf;
              return (
                <Command.Item
                  key={resource.id}
                  value={`resource-${resource.id}`}
                  onSelect={() => go(resource.href)}
                  className={itemClasses}
                >
                  <Icon size={15} className="shrink-0 text-ink-muted" aria-hidden />
                  <span className="min-w-0 shrink truncate font-medium">{resource.title}</span>
                  <Line>{[resource.subject, resource.context].filter(Boolean).join(" · ")}</Line>
                </Command.Item>
              );
            })}
          </Command.Group>
        ) : null}

        {hasQuery ? (
          <Command.Group className="mt-1 border-t border-line pt-1">
            <Command.Item value="search-all" onSelect={() => go(searchHref)} className={itemClasses}>
              <MagnifyingGlass size={15} className="shrink-0 text-ink-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate">Search for “{typed}”</span>
            </Command.Item>
          </Command.Group>
        ) : null}
      </Command.List>

      <div className="hidden h-9 items-center gap-4 border-t border-line px-3 text-xs text-ink-muted sm:flex">
        <Hint keys={["↑", "↓"]}>to navigate</Hint>
        <Hint keys={["↵"]}>to open</Hint>
        <Hint keys={["esc"]}>to close</Hint>
      </div>
    </Command.Dialog>
  );
}

function Line({ children }: { children: ReactNode }) {
  return <span className="ml-auto min-w-0 truncate pl-3 text-xs text-ink-muted">{children}</span>;
}

function Hint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
      {children}
    </span>
  );
}

"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";

import { isPlainClick, neighbours, PeekSheet, type PeekRow, usePeek } from "@/components/site/resource-peek";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { DataTable, NumTd, rowLinkClasses, Td, Tr } from "@/components/ui/table";
import { SearchField } from "@/components/ui/search-field";
import {
  type ExploreFilters,
  type ExploreKind,
  exploreHref,
  exploreKindLabel,
  formatWhere,
  hasActiveFilters,
  parseExploreParams,
  papersHref,
} from "@/lib/catalog/explore";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { SearchSelect } from "@/components/ui/search-select";
import { withSubject } from "@/lib/catalog/resources";
import { cn } from "@/lib/utils";

/**
 * Filter toolbar for /papers. Filters live in the URL: changing one navigates
 * (in a transition, so the current table stays up, dimmed, until the new one
 * arrives). The search box applies after a short pause. Without JavaScript the
 * form submits as a plain GET when Enter is pressed.
 */
export function PapersExplorer({
  filters,
  placeLabel,
  years,
  children,
}: {
  filters: ExploreFilters;
  /** The label of the place in ?where, read on the server. */
  placeLabel: string | null;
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
        {/* Side by side the three need ~381 px, more than the 370 px a 402 px phone (iPhone 17) has: on phones they
            share one row and a long value truncates. From sm up the wrapper drops out of the layout. */}
        <div className="flex w-full min-w-0 gap-2 sm:contents">
          <DropdownSelect
            name="kind"
            className="max-sm:gap-1 max-sm:pl-2"
            label="Kind"
            allLabel="All kinds"
            value={filters.kind ?? ""}
            onValueChange={(value) => go({ kind: parseExploreParams({ kind: value }).kind })}
            options={[
              { value: "paper", label: "Papers" },
              { value: "note", label: "Notes" },
              { value: "syllabus", label: "Syllabus" },
            ]}
          />
          <SearchSelect
            name="where"
            label="Where"
            allLabel="Anywhere"
            endpoint="/api/catalog/places"
            value={filters.where ? formatWhere(filters.where) : ""}
            selectedLabel={placeLabel}
            onValueChange={(value) => go({ where: parseExploreParams({ where: value }).where })}
            className="max-w-64 max-sm:gap-1 max-sm:pl-2"
          />
          <DropdownSelect
            name="year"
            className="max-sm:gap-1 max-sm:pl-2"
            label="Year"
            allLabel="Any year"
            value={filters.year ? String(filters.year) : ""}
            onValueChange={(value) => go({ year: parseExploreParams({ year: value }).year })}
            options={years.map((year) => ({ value: String(year), label: String(year) }))}
          />
        </div>
        {filters.sort !== "added" ? <input type="hidden" name="sort" value={filters.sort} /> : null}
        {hasActiveFilters(filters) ? (
          <Link
            href={exploreHref(filters, { q: "", kind: null, where: null, year: null, page: 1 })}
            scroll={false}
            className="px-1 text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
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

export type PapersRow = PeekRow & {
  kind: ExploreKind;
  subjectCode: string | null;
  where: string;
  /** "2024", or "2022–2024" for a PDF with papers from several years. */
  year: string | null;
  viewCount: number;
  downloadCount: number;
  /** ISO date and its display text. */
  added: { iso: string; text: string } | null;
};

/**
 * The explorer's rows. A plain click opens the row in the peek panel
 * (?peek=<id>: slugs repeat across subjects); modifier clicks and
 * no-JavaScript visits follow the link to the resource page.
 */
export function PapersTable({ rows, head, footer }: { rows: PapersRow[]; head: ReactNode; footer: ReactNode }) {
  const { peek, open, step, close } = usePeek((key) => rows.some((row) => row.key === key));
  const row = peek ? (rows.find((item) => item.key === peek) ?? null) : null;
  const { prev, next } = neighbours(rows, row);

  return (
    <>
      <DataTable minWidth={880} footer={footer}>
        {head}
        <tbody>
          {rows.map((item) => (
            <Tr key={item.id} className={item.id === row?.id ? "bg-sunken" : undefined}>
              <Td className="max-w-72">
                <Link
                  href={item.href as Route}
                  prefetch={false}
                  className={rowLinkClasses}
                  onClick={(event) => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    open(item.key);
                  }}
                >
                  {/* The Subject column is off screen on a phone: lead with it here. */}
                  <span className="block truncate md:hidden">{withSubject(item.subjectName, item.title)}</span>
                  <span className="hidden truncate md:block">{item.title}</span>
                </Link>
              </Td>
              <Td>
                <Badge>{exploreKindLabel[item.kind]}</Badge>
              </Td>
              <Td className="max-w-64">
                <span className="block truncate">
                  {item.subjectName}
                  {item.subjectCode ? (
                    <span className="ml-1.5 font-mono text-ink-muted">{item.subjectCode}</span>
                  ) : null}
                </span>
              </Td>
              <Td className="hidden max-w-64 text-ink-muted lg:table-cell">
                <span className="block truncate">{item.where}</span>
              </Td>
              <NumTd className="whitespace-nowrap">{item.year ?? "—"}</NumTd>
              <NumTd>{item.viewCount}</NumTd>
              <NumTd>{item.downloadCount}</NumTd>
              <NumTd className="whitespace-nowrap">
                {item.added ? <time dateTime={item.added.iso}>{item.added.text}</time> : "—"}
              </NumTd>
            </Tr>
          ))}
        </tbody>
      </DataTable>
      <PeekSheet row={row} prev={prev} next={next} onStep={step} onClose={close} />
    </>
  );
}

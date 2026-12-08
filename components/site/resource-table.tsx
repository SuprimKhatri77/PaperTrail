"use client";

import { ArrowSquareOut, CaretDown, CaretUp } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { ResourceViewer, type ViewerFile } from "@/components/site/resource-viewer";
import { sendCounterBeacon } from "@/components/site/view-beacon";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { DataTable, EmptyState, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { SearchField } from "@/components/ui/table-filter";
import { Tab, TabCount, TabPanel, Tabs, TabsList } from "@/components/ui/tabs";

export type ResourceRow = {
  id: string;
  slug: string;
  href: string;
  title: string;
  /** Short first-column value: the year of a paper, "Unit 3" of a note. */
  lead: string;
  /** Main label of the row. */
  label: string;
  filesSummary: string;
  published: string | null;
  files: ViewerFile[];
};

type TabKey = "papers" | "notes";

function isPlainClick(event: React.MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.defaultPrevented
  );
}

function writeUrl(slug: string | null, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  if (slug) url.searchParams.set("peek", slug);
  else url.searchParams.delete("peek");
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/** Papers and notes of a subject as tabbed tables; a row opens in a peek panel. */
export function ResourceTable({
  papers,
  notes,
  subjectName,
}: {
  papers: ResourceRow[];
  notes: ResourceRow[];
  subjectName: string;
}) {
  const [tab, setTab] = useState<TabKey>(papers.length > 0 || notes.length === 0 ? "papers" : "notes");
  const [peek, setPeek] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // True when the open panel added a history entry (so closing can go back).
  const pushed = useRef(false);

  const show = useCallback(
    (slug: string | null) => {
      const where = !slug
        ? null
        : papers.some((row) => row.slug === slug)
          ? "papers"
          : notes.some((row) => row.slug === slug)
            ? "notes"
            : null;
      setPeek(where ? slug : null);
      if (where) setTab(where);
    },
    [papers, notes],
  );

  // Open from the address on first load, and follow back/forward.
  useEffect(() => {
    const fromUrl = () => new URLSearchParams(window.location.search).get("peek");
    queueMicrotask(() => show(fromUrl()));
    const onPop = () => {
      pushed.current = false;
      show(fromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  function open(slug: string) {
    if (peek) {
      writeUrl(slug, "replace");
    } else {
      writeUrl(slug, "push");
      pushed.current = true;
    }
    show(slug);
  }

  function close() {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
      return;
    }
    writeUrl(null, "replace");
    setPeek(null);
  }

  // The filter narrows the rows and what j/k steps through; a peeked row
  // stays open even when the filter hides it.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (item: ResourceRow) =>
    words.every((word) => `${item.lead} ${item.label} ${item.title}`.toLowerCase().includes(word));
  const shownPapers = words.length ? papers.filter(matches) : papers;
  const shownNotes = words.length ? notes.filter(matches) : notes;
  const all = tab === "papers" ? papers : notes;
  const list = tab === "papers" ? shownPapers : shownNotes;
  const row = peek ? (all.find((item) => item.slug === peek) ?? null) : null;
  const index = row ? list.indexOf(row) : -1;
  const prev = index > 0 ? list[index - 1] : null;
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null;
  const peekedId = row?.id;

  useEffect(() => {
    if (peekedId) sendCounterBeacon(peekedId, "view");
  }, [peekedId]);

  const hasRow = row !== null;
  useEffect(() => {
    if (!hasRow) return;
    const go = (target: ResourceRow | null) => {
      if (!target) return;
      writeUrl(target.slug, "replace");
      setPeek(target.slug);
    };
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      // Only j/k: the arrow keys keep scrolling the panel (image notes are long).
      if (event.key === "j") {
        event.preventDefault();
        go(next);
      } else if (event.key === "k") {
        event.preventDefault();
        go(prev);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasRow, prev, next]);

  const first = row?.files[0];

  return (
    <>
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabKey)}>
        <TabsList>
          <Tab value="papers">
            Question papers <TabCount>{papers.length}</TabCount>
          </Tab>
          <Tab value="notes">
            Notes <TabCount>{notes.length}</TabCount>
          </Tab>
        </TabsList>

        {all.length > 0 ? (
          <div className="flex items-center gap-2 border-b border-line px-4 py-2">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder={tab === "papers" ? "Filter by year or exam" : "Filter by unit or title"}
              label={tab === "papers" ? "Filter question papers" : "Filter notes"}
            />
            <p className="ml-auto hidden text-xs text-ink-muted sm:block">
              Click a row to peek · <kbd className="font-mono">j</kbd>/<kbd className="font-mono">k</kbd> to step
            </p>
          </div>
        ) : null}

        <TabPanel value="papers">
          {papers.length === 0 ? (
            <EmptyState title="No question papers yet" description="Papers for this subject will show up here." />
          ) : (
            <Table
              rows={shownPapers}
              total={papers.length}
              noun={["paper", "papers"]}
              leadLabel="Year"
              titleLabel="Exam"
              subjectName={subjectName}
              onOpen={open}
              peeked={row?.id}
            />
          )}
        </TabPanel>
        <TabPanel value="notes">
          {notes.length === 0 ? (
            <EmptyState title="No notes yet" description="Notes for this subject will show up here." />
          ) : (
            <Table
              rows={shownNotes}
              total={notes.length}
              noun={["note", "notes"]}
              leadLabel="Unit"
              titleLabel="Title"
              subjectName={subjectName}
              onOpen={open}
              peeked={row?.id}
            />
          )}
        </TabPanel>
      </Tabs>

      {row ? (
        <Sheet
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          title={row.title}
          description={`${subjectName} · ${row.filesSummary}`}
          actions={
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous (k)"
                title="Previous (k)"
                disabled={!prev}
                onClick={() => {
                  if (!prev) return;
                  writeUrl(prev.slug, "replace");
                  setPeek(prev.slug);
                }}
              >
                <CaretUp size={16} aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next (j)"
                title="Next (j)"
                disabled={!next}
                onClick={() => {
                  if (!next) return;
                  writeUrl(next.slug, "replace");
                  setPeek(next.slug);
                }}
              >
                <CaretDown size={16} aria-hidden />
              </Button>
              {first?.kind === "pdf" ? (
                <DownloadButton
                  resourceId={row.id}
                  url={first.url}
                  filename={downloadName(subjectName, row.title, first.name)}
                  variant="ghost"
                  size="sm"
                />
              ) : null}
              <ButtonLink href={row.href as Route} variant="secondary" size="sm">
                <ArrowSquareOut size={16} aria-hidden />
                Open page
              </ButtonLink>
            </>
          }
        >
          <ResourceViewer
            key={row.id}
            files={row.files}
            title={row.title}
            resourceId={row.id}
            subjectName={subjectName}
            fill
          />
        </Sheet>
      ) : null}
    </>
  );
}

function Table({
  rows,
  total,
  noun,
  leadLabel,
  titleLabel,
  subjectName,
  onOpen,
  peeked,
}: {
  rows: ResourceRow[];
  total: number;
  noun: [string, string];
  leadLabel: string;
  titleLabel: string;
  subjectName: string;
  onOpen: (slug: string) => void;
  /** The row open in the peek panel, shown as selected. */
  peeked?: string;
}) {
  const [one, many] = noun;
  return (
    <DataTable
      minWidth={480}
      footer={
        <span className="tabular" role="status">
          {rows.length === total ? `${total} ${total === 1 ? one : many}` : `${rows.length} of ${total} ${many}`}
        </span>
      }
    >
      <thead>
        <tr>
          <Th className="w-24">{leadLabel}</Th>
          <Th>{titleLabel}</Th>
          <Th>Files</Th>
          <Th className="hidden sm:table-cell">Published</Th>
          <Th className="w-14">
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <Td colSpan={5} className="h-24 text-center text-ink-muted">
              No {many} match the filter
            </Td>
          </tr>
        ) : null}
        {rows.map((row) => {
          const first = row.files[0];
          return (
            <Tr key={row.id} className={row.id === peeked ? "bg-sunken" : undefined}>
              <Td className="tabular font-mono text-xs text-ink-soft">{row.lead}</Td>
              <Td>
                <Link
                  href={row.href as Route}
                  prefetch={false}
                  className={rowLinkClasses}
                  onClick={(event) => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    onOpen(row.slug);
                  }}
                >
                  {row.label}
                </Link>
              </Td>
              <Td className="tabular font-mono text-xs text-ink-muted">{row.filesSummary}</Td>
              <Td className="hidden text-ink-muted sm:table-cell">{row.published ?? "—"}</Td>
              <Td className="py-0 pr-1 text-right">
                {first?.kind === "pdf" ? (
                  <DownloadButton
                    resourceId={row.id}
                    url={first.url}
                    filename={downloadName(subjectName, row.title, first.name)}
                    variant="ghost"
                    size="sm"
                    className="relative z-10"
                  >
                    <span className="sr-only">Download {row.title}</span>
                  </DownloadButton>
                ) : null}
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

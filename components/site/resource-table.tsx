"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { isPlainClick, neighbours, PeekSheet, type PeekRow, usePeek } from "@/components/site/resource-peek";
import { DataTable, EmptyState, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { SearchField } from "@/components/ui/table-filter";
import { Tab, TabCount, TabPanel, Tabs, TabsList } from "@/components/ui/tabs";

/** A row of the subject's tables; its peek key is the resource slug. */
export type ResourceRow = PeekRow & {
  slug: string;
  /** Short first-column value: the year of a paper, "Unit 3" of a note. */
  lead: string;
  /** Main label of the row. */
  label: string;
  published: string | null;
};

type TabKey = "papers" | "notes";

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
  const [query, setQuery] = useState("");
  const { peek, open, step, close } = usePeek((key) => {
    const where = papers.some((row) => row.key === key) ? "papers" : notes.some((row) => row.key === key) ? "notes" : null;
    if (where) setTab(where);
    return where !== null;
  });

  // The filter narrows the rows and what j/k steps through; a peeked row
  // stays open even when the filter hides it.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (item: ResourceRow) =>
    words.every((word) => `${item.lead} ${item.label} ${item.title}`.toLowerCase().includes(word));
  const shownPapers = words.length ? papers.filter(matches) : papers;
  const shownNotes = words.length ? notes.filter(matches) : notes;
  const all = tab === "papers" ? papers : notes;
  const list = tab === "papers" ? shownPapers : shownNotes;
  const row = peek ? (all.find((item) => item.key === peek) ?? null) : null;
  const { prev, next } = neighbours(list, row);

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

      {row ? <PeekSheet row={row} prev={prev} next={next} onStep={step} onClose={close} /> : null}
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
                    onOpen(row.key);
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

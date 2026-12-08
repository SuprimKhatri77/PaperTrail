import { ArrowUpRight } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { type FeedIndexGroup, FeedKeys, SeenBeacon } from "@/components/site/feed-client";
import { filesSummary, formatDate, plural, type SubjectData } from "@/components/site/resource-meta";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/table";
import { resourceHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";

/*
 * A subject's papers and notes read in place: question papers grouped by exam
 * year (newest first), notes by unit, each shown inline (the PDF embedded,
 * note pages as images) so nothing needs a click to be read.
 */

type Item = SubjectData["papers"][number];
type Group = { id: string; label: string; meta: string; items: { item: Item; label: string }[] };

const itemId = (item: Item) => `r-${item.slug}`;

/** Papers by year, newest first (the query already orders them); undated last. */
function paperGroups(papers: Item[]): Group[] {
  const groups = new Map<string, Group>();
  for (const paper of papers) {
    const key = paper.year ? String(paper.year) : "undated";
    const group = groups.get(key) ?? {
      id: `year-${key}`,
      label: paper.year ? String(paper.year) : "Year not given",
      meta: "",
      items: [],
    };
    group.items.push({ item: paper, label: paper.examLabel || paper.title });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, meta: plural(group.items.length, "paper") }));
}

/** Notes for the whole subject first, then unit by unit. */
function noteGroups(notes: Item[]): Group[] {
  const groups = new Map<string, Group>();
  for (const note of notes) {
    const key = note.unitNumber ? String(note.unitNumber) : "subject";
    const group = groups.get(key) ?? {
      id: `unit-${key}`,
      label: note.unitNumber ? `Unit ${note.unitNumber}` : "Whole subject",
      meta: "",
      items: [],
    };
    group.items.push({ item: note, label: note.title });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, meta: plural(group.items.length, "note") }));
}

/** The index for the right rail, matching the feed's sections. */
export function feedIndex(subject: SubjectData): FeedIndexGroup[] {
  const toIndex = (groups: Group[]) =>
    groups.map((group) => ({
      id: group.id,
      label: group.label,
      items: group.items.map(({ item, label }) => ({ id: itemId(item), label })),
    }));
  const sections: FeedIndexGroup[] = [];
  if (subject.papers.length) sections.push({ id: "papers", label: "Question papers", groups: toIndex(paperGroups(subject.papers)) });
  if (subject.notes.length) sections.push({ id: "notes", label: "Notes", groups: toIndex(noteGroups(subject.notes)) });
  return sections;
}

export function SubjectFeed({ subject, path }: { subject: SubjectData; path: SubjectPath }) {
  const papers = paperGroups(subject.papers);
  const notes = noteGroups(subject.notes);

  return (
    <>
      <FeedKeys />
      <JumpBar papers={papers} notes={notes} paperCount={subject.papers.length} noteCount={subject.notes.length} />
      <div className="grid gap-12 px-4 py-6 sm:px-6">
        <FeedSection id="papers" title="Question papers" count={subject.papers.length}>
          {papers.length === 0 ? (
            <EmptyState title="No question papers yet" description="Papers for this subject will show up here." />
          ) : (
            papers.map((group) => <FeedGroup key={group.id} group={group} subject={subject} path={path} />)
          )}
        </FeedSection>
        <FeedSection id="notes" title="Notes" count={subject.notes.length}>
          {notes.length === 0 ? (
            <EmptyState title="No notes yet" description="Notes for this subject will show up here." />
          ) : (
            notes.map((group) => <FeedGroup key={group.id} group={group} subject={subject} path={path} />)
          )}
        </FeedSection>
      </div>
    </>
  );
}

/** Links to each section and year, for screens without the right rail. */
function JumpBar({
  papers,
  notes,
  paperCount,
  noteCount,
}: {
  papers: Group[];
  notes: Group[];
  paperCount: number;
  noteCount: number;
}) {
  const link = "text-ink-soft underline-offset-4 hover:text-ink hover:underline";
  return (
    <nav
      aria-label="Jump to"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line px-4 py-2.5 text-[13px] sm:px-6"
    >
      <a href="#papers" className={link}>
        Question papers <span className="tabular font-mono text-[11px] text-ink-muted">{paperCount}</span>
      </a>
      {papers.map((group) => (
        <a key={group.id} href={`#${group.id}`} className="font-mono text-[12px] text-ink-muted hover:text-ink xl:hidden">
          {group.label}
        </a>
      ))}
      <span aria-hidden className="h-3.5 w-px bg-line" />
      <a href="#notes" className={link}>
        Notes <span className="tabular font-mono text-[11px] text-ink-muted">{noteCount}</span>
      </a>
      {notes.length > 1
        ? notes.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="font-mono text-[12px] text-ink-muted hover:text-ink xl:hidden">
              {group.label}
            </a>
          ))
        : null}
      <span className="ml-auto hidden text-xs text-ink-muted sm:inline">
        <kbd className="font-mono">j</kbd> / <kbd className="font-mono">k</kbd> next and previous
      </span>
    </nav>
  );
}

function FeedSection({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid scroll-mt-28 gap-8">
      <h2 id={`${id}-title`} className="flex items-baseline gap-2 text-[1.375rem] font-medium tracking-[-0.02em] text-ink">
        {title}
        <span className="tabular font-mono text-[12px] font-normal text-ink-muted">{count}</span>
      </h2>
      {children}
    </section>
  );
}

/** A year (or unit) heading with its papers hanging off it, tree(1)-style. */
function FeedGroup({ group, subject, path }: { group: Group; subject: SubjectData; path: SubjectPath }) {
  return (
    <div id={group.id} className="scroll-mt-28">
      <h3 className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink">
        {group.label}
        <span className="text-[11px] text-ink-muted">· {group.meta}</span>
      </h3>
      <ol className="lp-tree grid gap-6 [--tree-mid:1.375rem]">
        {group.items.map(({ item, label }) => (
          <li key={item.id}>
            <FeedItem item={item} label={label} subject={subject} path={path} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function FeedItem({ item, label, subject, path }: { item: Item; label: string; subject: SubjectData; path: SubjectPath }) {
  const first = item.files[0];
  const published = formatDate(item.publishedAt);
  const href = resourceHref(path, item.slug) as Route;
  return (
    <article id={itemId(item)} data-feed-item aria-labelledby={`${itemId(item)}-title`} className="scroll-mt-28">
      <SeenBeacon resourceId={item.id}>
        <div className="border border-line bg-surface">
          <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-4">
            <h4 id={`${itemId(item)}-title`} className="text-[14px] font-medium text-ink">
              <Link href={href} className="underline-offset-4 hover:underline">
                {label}
              </Link>
            </h4>
            <span className="tabular font-mono text-[11px] text-ink-muted">
              {filesSummary(item.files)}
              {published ? ` · ${published}` : ""}
            </span>
            <span className="ml-auto flex items-center gap-1">
              {first?.kind === "pdf" ? (
                <DownloadButton
                  resourceId={item.id}
                  url={first.url}
                  filename={downloadName(subject.name, item.title, first.name)}
                  variant="ghost"
                  size="sm"
                >
                  Download
                </DownloadButton>
              ) : null}
              <Link href={href} className={buttonClasses({ variant: "ghost", size: "sm" })}>
                Open
                <ArrowUpRight size={13} aria-hidden />
              </Link>
            </span>
          </header>
          <div className={first?.kind === "pdf" ? "sm:h-[78vh] sm:max-h-[1100px]" : "max-h-[85vh] overflow-y-auto"}>
            <ResourceViewer
              files={item.files.map((file) => ({
                id: file.id,
                kind: file.kind,
                url: file.url,
                name: file.name,
                sizeBytes: file.sizeBytes,
                width: file.width,
                height: file.height,
              }))}
              title={item.title}
              resourceId={item.id}
              subjectName={subject.name}
              fill
              lazy
            />
          </div>
        </div>
      </SeenBeacon>
    </article>
  );
}

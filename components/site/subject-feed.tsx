import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { type FeedIndexGroup, FeedKeys, FeedTabs, SeenBeacon } from "@/components/site/feed-client";
import { filesSummary, formatDate, plural, type SubjectData } from "@/components/site/resource-meta";
import { FullscreenButton } from "@/components/site/fullscreen";
import { RequestAnyPaper, RequestPapers } from "@/components/site/request-papers";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { questionCount, questionIndex, SubjectQuestionsPanel } from "@/components/site/subject-questions";
import { viewerId } from "@/components/site/viewer-id";
import { ArrowLink } from "@/components/ui/arrow-link";
import { EmptyState } from "@/components/ui/table";
import { questionsHref, resourceHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";
import { yearsLabel } from "@/lib/catalog/years";

/*
 * A subject's papers, notes and syllabus read in place, in the order set
 * in the admin (by default newest year first, notes by unit): question
 * papers grouped by exam year, notes by unit, a heading where its group's
 * first item is. Each is shown inline (the PDF embedded, note pages as images) so nothing needs
 * a click to be read.
 */

type Item = SubjectData["papers"][number];
type Group = { id: string; label: string; meta: string; items: { item: Item; label: string }[] };

const itemId = (item: Item) => `r-${item.slug}`;

/** Papers by year, in the order the query gives (a year's heading sits at its first paper). */
function paperGroups(papers: Item[]): Group[] {
  const groups = new Map<string, Group>();
  for (const paper of papers) {
    // "2022–2024" (one PDF, several years) is a heading of its own.
    const years = yearsLabel(paper);
    const key = years ? years.replace("–", "-") : "undated";
    const group = groups.get(key) ?? {
      id: `year-${key}`,
      label: years || "Year not given",
      meta: "",
      items: [],
    };
    // Under the "2026" heading a paper titled "2026" reads "Question paper", not "2026" again.
    const label = paper.examLabel || (paper.title === years ? "Question paper" : paper.title);
    group.items.push({ item: paper, label });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, meta: plural(group.items.length, "paper") }));
}

/** Notes by unit, in the order the query gives (by default whole-subject first, then unit by unit). */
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

/** Syllabi in the query's order, one heading each (the year it took effect); the newest year is "latest". */
function syllabusGroups(syllabi: Item[]): Group[] {
  // The first with the highest year, or the first shown if none has a year.
  const latest = syllabi.reduce<Item | undefined>(
    (best, syllabus) => (!best || (syllabus.year ?? -Infinity) > (best.year ?? -Infinity) ? syllabus : best),
    undefined,
  );
  return syllabi.map((syllabus) => ({
    id: `syllabus-${syllabus.slug}`,
    label: syllabus.year ? String(syllabus.year) : "Year not given",
    meta: syllabus === latest ? "latest" : "earlier",
    items: [{ item: syllabus, label: syllabus.title }],
  }));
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
  if (subject.papers.length)
    sections.push({ id: "papers", label: "Question papers", groups: toIndex(paperGroups(subject.papers)) });
  if (subject.notes.length) sections.push({ id: "notes", label: "Notes", groups: toIndex(noteGroups(subject.notes)) });
  if (subject.syllabi.length) {
    sections.push({ id: "syllabus", label: "Syllabus", groups: toIndex(syllabusGroups(subject.syllabi)) });
  }
  if (questionCount(subject.questions)) {
    sections.push({ id: "questions", label: "Questions", groups: questionIndex(subject.questions) });
  }
  return sections;
}

export function SubjectFeed({ subject, path }: { subject: SubjectData; path: SubjectPath }) {
  const papers = paperGroups(subject.papers);
  const notes = noteGroups(subject.notes);
  const syllabi = syllabusGroups(subject.syllabi);
  const groups = (list: Group[]) =>
    list.map((group) => <FeedGroup key={group.id} group={group} subject={subject} path={path} />);

  return (
    <>
      <FeedKeys />
      <FeedTabs
        // The first tab with something in it, papers first.
        defaultIndex={papers.length ? 0 : notes.length ? 1 : syllabi.length ? 2 : 0}
        aside={
          <span className="hidden sm:inline">
            <kbd className="font-mono">j</kbd> / <kbd className="font-mono">k</kbd> next and previous
          </span>
        }
        tabs={[
          {
            id: "papers",
            label: "Question papers",
            shortLabel: "Papers",
            count: subject.papers.length,
            panel: (
              <FeedPanel title="Question papers" jump={papers}>
                {/* No papers: ask for any year (there's no first year to count gaps from). */}
                {papers.length === 0 ? <RequestAnyPaper subjectId={subject.id} /> : groups(papers)}
                {subject.missingPaperYears.length ? (
                  <RequestPapers subjectId={subject.id} years={subject.missingPaperYears} />
                ) : null}
              </FeedPanel>
            ),
          },
          {
            id: "notes",
            label: "Notes",
            count: subject.notes.length,
            panel: (
              <FeedPanel title="Notes" jump={notes}>
                {notes.length === 0 ? (
                  <EmptyState title="No notes yet" description="Notes for this subject will show up here." />
                ) : (
                  groups(notes)
                )}
              </FeedPanel>
            ),
          },
          {
            id: "syllabus",
            label: "Syllabus",
            count: subject.syllabi.length,
            panel: (
              <FeedPanel title="Syllabus" jump={syllabi}>
                {syllabi.length === 0 ? (
                  <EmptyState title="No syllabus yet" description="The syllabus for this subject will show up here." />
                ) : (
                  groups(syllabi)
                )}
              </FeedPanel>
            ),
          },
          // Only once the admin has published some: an empty tab on every subject would only disappoint.
          ...(questionCount(subject.questions)
            ? [
                {
                  id: "questions",
                  label: "Questions",
                  count: questionCount(subject.questions),
                  panel: (
                    <FeedPanel title="Questions" jump={[]}>
                      <SubjectQuestionsPanel questions={subject.questions} path={path} />
                      {/* Its own address too: one search engines and answer engines can read and link to. */}
                      <ArrowLink href={questionsHref(path)}>The questions on a page of their own</ArrowLink>
                    </FeedPanel>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

/** One tab's content: year (or unit) links for screens without the rail, then the groups. */
function FeedPanel({ title, jump, children }: { title: string; jump: Group[]; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-8 px-4 py-6 sm:px-6">
      {jump.length > 1 ? (
        <nav aria-label={`${title} by group`} className="-mb-2 flex flex-wrap gap-x-4 gap-y-1 xl:hidden">
          {jump.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="font-mono text-[12px] text-ink-muted hover:text-ink">
              {group.label}
            </a>
          ))}
        </nav>
      ) : null}
      {children}
    </section>
  );
}

/** A year (or unit) heading with its papers hanging off it, tree(1)-style. */
function FeedGroup({ group, subject, path }: { group: Group; subject: SubjectData; path: SubjectPath }) {
  return (
    <div id={group.id} className="scroll-mt-28">
      <h2 className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink">
        {group.label}
        <span className="text-[11px] text-ink-muted">· {group.meta}</span>
      </h2>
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

function FeedItem({
  item,
  label,
  subject,
  path,
}: {
  item: Item;
  label: string;
  subject: SubjectData;
  path: SubjectPath;
}) {
  const first = item.files[0];
  const published = formatDate(item.publishedAt);
  const href = resourceHref(path, item.slug) as Route;
  return (
    <article id={itemId(item)} data-feed-item aria-labelledby={`${itemId(item)}-title`} className="scroll-mt-28">
      <SeenBeacon resourceId={item.id}>
        <div className="border border-line bg-surface">
          <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-4">
            <h3 id={`${itemId(item)}-title`} className="text-[14px] font-medium text-ink">
              <Link href={href} className="underline-offset-4 hover:underline">
                {label}
              </Link>
            </h3>
            <span className="tabular font-mono text-[11px] text-ink-muted">
              {filesSummary(item.files)}
              {published ? ` · ${published}` : ""}
            </span>
            <span className="ml-auto flex items-center gap-1">
              {first ? <FullscreenButton target={viewerId(item.id)} variant="ghost" /> : null}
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
              <ArrowLink href={href} direction="out" className="px-2.5">
                Open
              </ArrowLink>
            </span>
          </header>
          {/* Phones draw a PDF's pages one under the other: scrolled in a box, like a scan's pages. */}
          <div
            className={
              first?.kind === "pdf"
                ? "max-sm:max-h-[85vh] max-sm:overflow-y-auto sm:h-[78vh] sm:max-h-[1100px]"
                : "max-h-[85vh] overflow-y-auto"
            }
          >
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

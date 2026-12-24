import {
  ArrowDown,
  Books,
  CaretDown,
  CaretRight,
  CaretUp,
  DownloadSimple,
  FilePdf,
  ListBullets,
  MagnifyingGlass,
  Notebook,
} from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { formatCompact } from "@/components/site/dashboard";
import { cn } from "@/lib/utils";

/*
 * Small, live renderings of Hernehoraa's own screens for the landing page's
 * tool tabs. They use real catalog data and the app's look, scaled down, so
 * they stay true as the library grows (no screenshots to go stale).
 * Decorative: they are aria-hidden, and each tab links to the real page.
 */

export function AppWindow({ path, children, className }: { path: string; children: ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("overflow-hidden border border-line bg-paper text-ink shadow-sm select-none", className)}
    >
      <div className="flex h-8 items-center gap-3 border-b border-line bg-sunken/60 px-3">
        <span className="flex gap-1.5">
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="size-2 rounded-full bg-ink/15" />
          ))}
        </span>
        <span className="min-w-0 truncate font-mono text-[10px] text-ink-muted">hernehoraa{path}</span>
      </div>
      {children}
    </div>
  );
}

const cell = "h-7 border-b border-line px-2 first:pl-3 last:pr-3";

function Th({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <th className={cn(cell, "text-left text-[10px] font-medium whitespace-nowrap text-ink-muted", className)}>
      {children}
    </th>
  );
}

function Td({ className, children }: { className?: string; children?: ReactNode }) {
  return <td className={cn(cell, "text-[11px] whitespace-nowrap", className)}>{children}</td>;
}

function Chip({ active, children }: { active?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm border px-1.5 text-[10px]",
        active ? "border-ink/40 text-ink" : "border-line-strong text-ink-muted",
      )}
    >
      {children}
      <CaretDown size={8} />
    </span>
  );
}

function KindBadge({ kind }: { kind: "paper" | "note" }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 items-center rounded-sm border px-1 text-[9px] font-medium",
        kind === "note" ? "border-transparent bg-accent-soft text-accent" : "border-line bg-sunken text-ink-soft",
      )}
    >
      {kind === "note" ? "Note" : "Paper"}
    </span>
  );
}

export type PreviewRow = {
  id: string;
  title: string;
  subject: string;
  where: string;
  kind: "paper" | "note";
  /** "2024", or "2022–2024" for a PDF with papers from several years. */
  year: string | null;
  views: number;
  downloads: number;
};

/** The /papers explorer: toolbar with filters, rows sorted by views. */
export function ExplorerPreview({ rows }: { rows: PreviewRow[] }) {
  return (
    <AppWindow path="/papers?sort=views">
      <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
        <span className="flex h-5 w-36 items-center gap-1 overflow-hidden rounded-sm border border-line-strong px-1.5 font-mono text-[9px] whitespace-nowrap text-ink-faint">
          <MagnifyingGlass size={9} /> Search title, subject…
        </span>
        <Chip>All kinds</Chip>
        <Chip active>Anywhere</Chip>
        <Chip>Any year</Chip>
      </div>
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <Th>Title</Th>
            <Th>Kind</Th>
            <Th className="max-sm:hidden">Where</Th>
            <Th className="text-right">Year</Th>
            <Th className="text-right">
              <span className="inline-flex items-center gap-0.5 text-ink">
                <ArrowDown size={8} /> Views
              </span>
            </Th>
            <Th className="text-right max-sm:hidden">Downloads</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <Td className="max-w-48 truncate font-medium">
                {row.subject} <span className="font-normal text-ink-muted">· {row.title}</span>
              </Td>
              <Td>
                <KindBadge kind={row.kind} />
              </Td>
              <Td className="max-w-40 truncate text-ink-muted max-sm:hidden">{row.where}</Td>
              <Td className="text-right font-mono whitespace-nowrap text-ink-soft">{row.year ?? "—"}</Td>
              <Td className="text-right font-mono text-ink-soft">{formatCompact(row.views)}</Td>
              <Td className="text-right font-mono text-ink-soft max-sm:hidden">{formatCompact(row.downloads)}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </AppWindow>
  );
}

export type BrowseProgram = {
  university: { name: string; slug: string };
  program: { label: string; slug: string };
  siblings: string[];
  term: string;
  terms: string[];
  subjects: { id: string; name: string; code: string | null; papers: number; notes: number }[];
};

/** The catalog tree in the sidebar and one semester's subjects. */
export function BrowsePreview({ data }: { data: BrowseProgram }) {
  return (
    <AppWindow path={`/u/${data.university.slug}/${data.program.slug}`}>
      <div className="flex">
        <div className="hidden w-44 shrink-0 border-r border-line bg-sidebar p-2 text-[11px] sm:block">
          <p className="px-1.5 pb-1 text-[10px] text-ink-muted">Universities</p>
          <p className="flex items-center gap-1 px-1.5 py-1">
            <CaretDown size={9} className="text-ink-muted" />
            <span className="truncate">{data.university.name}</span>
          </p>
          <div className="ml-3 border-l border-line pl-1.5">
            <p className="flex items-center gap-1 rounded-sm bg-sidebar-accent px-1.5 py-1 font-medium">
              <CaretDown size={9} className="text-ink-muted" />
              {data.program.label}
            </p>
            <div className="ml-2.5 border-l border-line pl-1.5">
              {data.terms.map((term) => (
                <p
                  key={term}
                  className={cn("px-1.5 py-[3px]", term === data.term ? "font-medium text-ink" : "text-ink-muted")}
                >
                  {term}
                </p>
              ))}
            </div>
            {data.siblings.map((sibling) => (
              <p key={sibling} className="flex items-center gap-1 px-1.5 py-1 text-ink-muted">
                <CaretRight size={9} />
                {sibling}
              </p>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex h-9 items-center gap-1.5 border-b border-line px-3 text-[11px] text-ink-muted">
            Universities <span>/</span> {data.university.name} <span>/</span>
            <span className="text-ink">{data.program.label}</span>
          </div>
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                <Th>Subject</Th>
                <Th>Code</Th>
                <Th className="text-right">Papers</Th>
                <Th className="text-right">Notes</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td
                  colSpan={4}
                  className="h-6 border-b border-line bg-sunken/50 px-3 text-[10px] font-medium text-ink-muted"
                >
                  {data.term}
                </td>
              </tr>
              {data.subjects.map((subject) => (
                <tr key={subject.id}>
                  <Td className="font-medium">{subject.name}</Td>
                  <Td className="font-mono text-ink-muted">{subject.code ?? "—"}</Td>
                  <Td className="text-right font-mono text-ink-soft">{subject.papers}</Td>
                  <Td className="text-right font-mono text-ink-soft">{subject.notes}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppWindow>
  );
}

/** A subject's papers with one open in the side panel. */
export function PeekPreview({
  subject,
  rows,
}: {
  subject: string;
  rows: { id: string; year: string; exam: string }[];
}) {
  const open = rows[1] ?? rows[0];
  return (
    <AppWindow path="/…?peek=…">
      <div className="relative flex min-h-64">
        <div className="min-w-0 flex-1 opacity-60">
          <div className="flex h-9 items-center gap-3 border-b border-line px-3 text-[11px]">
            <span className="border-b-2 border-ink pb-2.5 pt-3 font-medium">Question papers</span>
            <span className="pt-0.5 text-ink-muted">Notes</span>
          </div>
          <table className="w-full border-separate border-spacing-0">
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={row === open ? "bg-sunken" : undefined}>
                  <Td className="w-12 font-mono whitespace-nowrap text-ink-soft">{row.year}</Td>
                  <Td className="font-medium">{row.exam}</Td>
                  <Td className="text-right text-ink-muted">PDF</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="absolute inset-y-0 right-0 flex w-[62%] flex-col border-l border-line bg-paper shadow-float sm:w-[55%]">
          <div className="flex items-start justify-between gap-2 border-b border-line px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium">
                {open ? `${open.year} ${open.exam}` : "Question paper"}
              </p>
              <p className="truncate text-[10px] text-ink-muted">{subject} · PDF</p>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-ink-muted">
              <CaretUp size={11} />
              <CaretDown size={11} />
              <span className="ml-1 inline-flex h-5 items-center gap-1 rounded-sm border border-line-strong px-1.5 text-[10px] text-ink">
                <DownloadSimple size={10} /> Download
              </span>
            </span>
          </div>
          <div className="flex-1 bg-sunken/60 p-3">
            <div className="mx-auto grid max-w-56 gap-1.5 bg-paper p-3 shadow-sm">
              <span className="mx-auto h-1.5 w-1/2 bg-ink/40" />
              <span className="mx-auto mb-1.5 h-1 w-1/3 bg-ink/20" />
              {[92, 80, 86, 60, 90, 74, 84, 52].map((width, index) => (
                <span key={index} className="h-1 bg-ink/12" style={{ width: `${width}%` }} />
              ))}
            </div>
          </div>
          <p className="border-t border-line px-3 py-1.5 font-mono text-[9px] text-ink-muted">
            j / k to step · esc to close
          </p>
        </div>
      </div>
    </AppWindow>
  );
}

export type SearchPreviewData = {
  query: string;
  subjects: { id: string; name: string; code: string | null; context: string }[];
  resources: { id: string; kind: "question_paper" | "note" | "syllabus"; title: string; context: string }[];
};

/** The ⌘K palette with live results for a real query. */
export function SearchPreview({ data }: { data: SearchPreviewData }) {
  return (
    <div aria-hidden className="relative select-none">
      <AppWindow path="/" className="opacity-50">
        <div className="h-[22rem]" />
      </AppWindow>
      <div className="absolute inset-x-4 top-8 mx-auto max-w-lg overflow-hidden rounded-lg border border-line bg-paper shadow-float sm:inset-x-10">
        <div className="flex h-10 items-center gap-2 border-b border-line px-3 text-[12px]">
          <MagnifyingGlass size={13} className="text-ink-muted" />
          <span className="text-ink">{data.query}</span>
          <span className="h-3.5 w-px animate-pulse bg-ink" />
        </div>
        <div className="p-1.5">
          {data.subjects.length ? (
            <p className="px-2 pt-1 pb-1 text-[10px] font-medium text-ink-muted">Subjects</p>
          ) : null}
          {data.subjects.map((subject, index) => (
            <p
              key={subject.id}
              className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-[11px]", index === 0 && "bg-sunken")}
            >
              <Books size={12} className="text-ink-muted" />
              <span className="font-medium">{subject.name}</span>
              {subject.code ? <span className="font-mono text-[10px] text-ink-muted">{subject.code}</span> : null}
              <span className="ml-auto truncate text-[10px] text-ink-muted">{subject.context}</span>
            </p>
          ))}
          {data.resources.length ? (
            <p className="px-2 pt-2 pb-1 text-[10px] font-medium text-ink-muted">Papers and notes</p>
          ) : null}
          {data.resources.map((resource) => {
            const Icon = resource.kind === "note" ? Notebook : resource.kind === "syllabus" ? ListBullets : FilePdf;
            return (
              <p key={resource.id} className="flex h-8 items-center gap-2 rounded-md px-2 text-[11px]">
                <Icon size={12} className="text-ink-muted" />
                <span className="truncate font-medium">{resource.title}</span>
                <span className="ml-auto truncate text-[10px] text-ink-muted">{resource.context}</span>
              </p>
            );
          })}
        </div>
        <div className="flex h-7 items-center gap-3 border-t border-line px-3 text-[9px] text-ink-muted">
          <span>↑↓ to navigate</span>
          <span>↵ to open</span>
          <span>esc to close</span>
        </div>
      </div>
    </div>
  );
}

/** My semester: one semester's subjects, each with its papers, newest paper and questions. */
export function SemesterPreview({ data }: { data: BrowseProgram }) {
  return (
    <AppWindow path="/my-semester">
      <div className="p-3">
        <div className="rounded-md border border-line">
          <div className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium">
                {data.program.label} {data.term}
              </p>
              <p className="truncate text-[10px] text-ink-muted">{data.university.name}</p>
            </div>
            <span className="shrink-0 text-[10px] text-ink-muted underline underline-offset-2">Change</span>
          </div>
          <ul className="divide-y divide-line text-[11px]">
            {data.subjects.map((subject) => (
              <li key={subject.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                <span className="min-w-0 truncate">
                  {subject.name}
                  {subject.code ? (
                    <span className="ml-1.5 font-mono text-[9px] text-ink-muted">{subject.code}</span>
                  ) : null}
                </span>
                <span className="tabular shrink-0 font-mono text-[10px] text-ink-muted">
                  {subject.papers} papers · {subject.notes} notes
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AppWindow>
  );
}

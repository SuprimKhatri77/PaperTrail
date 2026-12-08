import { CaretRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { PageHeading, SitePage } from "@/components/site/page";
import {
  filesSummary,
  plural,
  type SubjectData,
  subjectCrumbs,
} from "@/components/site/resource-meta";
import { resourceHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";

type Item = SubjectData["papers"][number];

const tabClasses =
  "-mb-px border-b border-transparent pb-3 text-ink-soft transition-colors hover:border-ink hover:text-ink";

export function SubjectView({ subject, path }: { subject: SubjectData; path: SubjectPath }) {
  const { papers, notes } = subject;

  const years = new Map<number | null, Item[]>();
  for (const paper of papers) {
    years.set(paper.year, [...(years.get(paper.year) ?? []), paper]);
  }
  const yearGroups = [...years.entries()].sort(([a], [b]) => (b ?? -1) - (a ?? -1));

  return (
    <SitePage>
      <PageHeading
        crumbs={subjectCrumbs(subject, path, false)}
        eyebrow={subject.code}
        title={subject.name}
        description={
          subject.description ??
          `${plural(papers.length, "question paper")} and ${plural(notes.length, "note")}`
        }
      />

      <nav aria-label="On this page" className="mb-8 flex gap-5 border-b border-line text-sm">
        <a href="#papers" className={tabClasses}>
          Question papers{" "}
          <span className="tabular font-mono text-xs text-ink-muted">{papers.length}</span>
        </a>
        <a href="#notes" className={tabClasses}>
          Notes <span className="tabular font-mono text-xs text-ink-muted">{notes.length}</span>
        </a>
      </nav>

      <div className="grid gap-12 lg:grid-cols-2">
        <section id="papers" aria-labelledby="papers-heading" className="scroll-mt-24">
          <SectionTitle id="papers-heading" count={papers.length}>
            Question papers
          </SectionTitle>
          {papers.length === 0 ? (
            <Empty>No question papers yet</Empty>
          ) : (
            <div className="space-y-6">
              {yearGroups.map(([year, items]) => (
                <div key={year ?? "none"}>
                  <h3 className="tabular mb-2 font-mono text-sm text-ink-muted">
                    {year ?? "Undated"}
                  </h3>
                  <ResourceList>
                    {items.map((item) => (
                      <ResourceRow
                        key={item.id}
                        item={item}
                        href={resourceHref(path, item.slug)}
                        label={item.examLabel || item.title}
                      />
                    ))}
                  </ResourceList>
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="notes" aria-labelledby="notes-heading" className="scroll-mt-24">
          <SectionTitle id="notes-heading" count={notes.length}>
            Notes
          </SectionTitle>
          {notes.length === 0 ? (
            <Empty>No notes yet</Empty>
          ) : (
            <ResourceList>
              {notes.map((item) => (
                <ResourceRow
                  key={item.id}
                  item={item}
                  href={resourceHref(path, item.slug)}
                  label={
                    item.unitNumber
                      ? `Unit ${item.unitNumber}${item.unitTitle ? ` · ${item.unitTitle}` : ""}`
                      : item.title
                  }
                />
              ))}
            </ResourceList>
          )}
        </section>
      </div>
    </SitePage>
  );
}

export function SubjectViewSkeleton() {
  return (
    <SitePage>
      <div className="mb-10" aria-hidden>
        <span className="skeleton mb-6 block h-3.5 w-64 max-w-full" />
        <span className="skeleton mb-3 block h-3 w-20" />
        <span className="skeleton block h-10 w-72 max-w-full" />
        <span className="skeleton mt-4 block h-4 w-80 max-w-full" />
      </div>
      <div className="mb-8 border-b border-line pb-3" aria-hidden>
        <span className="skeleton block h-4 w-48" />
      </div>
      <div className="grid gap-12 lg:grid-cols-2" aria-hidden>
        {[0, 1].map((column) => (
          <div key={column}>
            <span className="skeleton mb-4 block h-6 w-40" />
            <span className="skeleton block h-40 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </SitePage>
  );
}

function SectionTitle({ id, count, children }: { id: string; count: number; children: string }) {
  return (
    <h2 id={id} className="mb-4 flex items-baseline gap-2 text-xl font-medium tracking-[-0.01em]">
      {children}
      <span className="tabular font-mono text-xs font-normal text-ink-muted">{count}</span>
    </h2>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-muted">
      {children}
    </p>
  );
}

function ResourceList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised">
      {children}
    </ul>
  );
}

function ResourceRow({
  item,
  href,
  label,
}: {
  item: Item;
  href: ReturnType<typeof resourceHref>;
  label: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-sunken"
      >
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-medium">{label}</span>
          <span className="tabular mt-0.5 block font-mono text-xs text-ink-muted">
            {filesSummary(item.files)}
          </span>
        </span>
        <CaretRight
          size={14}
          aria-hidden
          className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

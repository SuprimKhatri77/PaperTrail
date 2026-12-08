import {
  CaretRight,
  DownloadSimple,
  FilePdf,
  MagnifyingGlass,
  Notebook,
} from "@phosphor-icons/react/ssr";
import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { ClassGrid, ClassGridSkeleton } from "@/components/site/class-grid";
import {
  UniversityGrid,
  UniversityGridSkeleton,
} from "@/components/site/university-card";
import { buttonClasses } from "@/components/ui/button";
import { Frame } from "@/components/ui/frame";
import { Input } from "@/components/ui/input";
import { Mark } from "@/components/ui/mark";
import {
  classesHref,
  resourceHref,
  subjectPathOf,
  universitiesHref,
} from "@/lib/catalog/paths";
import {
  getCatalogStats,
  listRecentResources,
  listSchoolClasses,
  listUniversities,
} from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";

const trail = ["Pokhara University", "BCA", "Semester 1", "Microprocessor"];

const papers = [
  { year: 2025, label: "Fall regular", pages: 4 },
  { year: 2024, label: "Fall regular", pages: 4 },
  { year: 2023, label: "Fall regular", pages: 3 },
  { year: 2023, label: "Spring back", pages: 3 },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-24">
      <div className="grid gap-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16">
        <section className="animate-rise">
          <h1 className="text-[40px] leading-[1.05] font-medium tracking-[-0.03em] text-ink sm:text-[56px]">
            <Mark>Past papers</Mark> and notes for your course, sorted
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-[1.65] text-ink-soft">
            Pick your university and course, or your school class. Every
            question paper by year and every note by unit, readable in the
            browser or ready to download.
          </p>
          <form
            action="/search"
            role="search"
            className="mt-8 flex max-w-[34rem] gap-2"
          >
            <label htmlFor="home-search" className="sr-only">
              Search papers and notes
            </label>
            <Input
              id="home-search"
              name="q"
              type="search"
              placeholder="Search a subject, course or year"
              autoComplete="off"
              className="h-11 min-w-0 flex-1"
            />
            <button type="submit" className={buttonClasses({ size: "lg" })}>
              <MagnifyingGlass size={16} aria-hidden />
              Search
            </button>
          </form>
          <Suspense fallback={<StatsSkeleton />}>
            <Stats />
          </Suspense>
        </section>

        <Frame
          className="animate-rise bg-surface [animation-delay:80ms]"
          aria-label="Preview of a subject page"
        >
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-3.5 text-[13px] text-ink-muted">
            {trail.map((step, index) => (
              <span key={step} className="inline-flex items-center gap-1.5">
                {index > 0 ? <CaretRight size={11} aria-hidden /> : null}
                <span
                  className={
                    index === trail.length - 1 ? "text-ink" : undefined
                  }
                >
                  {step}
                </span>
              </span>
            ))}
          </div>
          <div className="px-5 pt-5 pb-2">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-xl font-medium tracking-[-0.01em]">
                Microprocessor
              </h2>
              <span className="font-mono text-xs text-ink-muted">CMP 214</span>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              4 question papers · 6 unit notes
            </p>
          </div>
          <ul className="px-2 pb-3">
            {papers.map((paper) => (
              <li
                key={`${paper.year}-${paper.label}`}
                className="flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-sunken"
              >
                <FilePdf size={18} className="text-ink-muted" aria-hidden />
                <span className="font-mono text-sm tabular text-ink">
                  {paper.year}
                </span>
                <span className="text-sm text-ink-soft">{paper.label}</span>
                <span className="ml-auto font-mono text-xs text-ink-muted">
                  {paper.pages} pp
                </span>
                <DownloadSimple
                  size={16}
                  className="text-ink-muted"
                  aria-hidden
                />
              </li>
            ))}
          </ul>
        </Frame>
      </div>

      <div className="mt-20 space-y-16">
        <Section
          title="Universities"
          href={universitiesHref}
          id="universities-heading"
        >
          <Suspense fallback={<UniversityGridSkeleton />}>
            <Universities />
          </Suspense>
        </Section>
        <Section title="School" href={classesHref} id="school-heading">
          <Suspense fallback={<ClassGridSkeleton />}>
            <Classes />
          </Suspense>
        </Section>
        <Section title="Recently added" id="recent-heading">
          <Suspense fallback={<RecentSkeleton />}>
            <Recent />
          </Suspense>
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  href,
  id,
  children,
}: {
  title: string;
  href?: ComponentProps<typeof Link>["href"];
  id: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-xl font-medium tracking-[-0.01em]">
          {title}
        </h2>
        {href ? (
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            View all
            <span className="sr-only"> {title.toLowerCase()}</span>
            <CaretRight size={12} aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="hatch rounded-xl border border-dashed border-line-strong px-6 py-8 text-center text-sm text-ink-soft">
      {children}
    </p>
  );
}

async function Stats() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const stats = await getCatalogStats();
  const items = [
    ["papers", stats.papers],
    ["notes", stats.notes],
    ["subjects", stats.subjects],
    ["universities", stats.universities],
  ] as const;
  return (
    <p className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
      {items.map(([label, value]) => (
        <span key={label}>
          <span className="font-mono tabular text-ink-soft">{value}</span>{" "}
          {label}
        </span>
      ))}
    </p>
  );
}

function StatsSkeleton() {
  return (
    <div className="mt-6 flex h-5 items-center gap-5" aria-hidden>
      <span className="skeleton h-3.5 w-16" />
      <span className="skeleton h-3.5 w-14" />
      <span className="skeleton h-3.5 w-20" />
      <span className="skeleton h-3.5 w-24" />
    </div>
  );
}

async function Universities() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const universities = await listUniversities();
  if (universities.length === 0)
    return <EmptyNote>No universities have been added yet.</EmptyNote>;
  return <UniversityGrid universities={universities} />;
}

async function Classes() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const classes = await listSchoolClasses();
  if (classes.length === 0)
    return <EmptyNote>No school classes have been added yet.</EmptyNote>;
  return <ClassGrid classes={classes} />;
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

async function Recent() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const rows = await listRecentResources(8);
  const items = rows.flatMap((row) => {
    const path = subjectPathOf(row);
    return path ? [{ row, href: resourceHref(path, row.slug) }] : [];
  });
  if (items.length === 0) {
    return (
      <EmptyNote>
        Nothing has been published yet. New papers and notes will appear here.
      </EmptyNote>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface-raised shadow-sm">
      {items.map(({ row, href }) => {
        const Icon = row.kind === "note" ? Notebook : FilePdf;
        const parent = row.university
          ? [
              row.university.shortName,
              row.program?.shortName ?? row.program?.name,
            ]
          : [row.schoolClass?.name];
        const context = [
          ...parent,
          row.program && row.subject.term !== null
            ? termLabel(row.program.termSystem, row.subject.term)
            : null,
          row.subject.name,
        ].filter(Boolean);
        return (
          <li key={row.id}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-sunken"
            >
              <Icon size={18} className="shrink-0 text-ink-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">
                  {row.title}
                </span>
                <span className="block truncate text-xs text-ink-muted">
                  {context.join(" · ")}
                </span>
              </span>
              {row.publishedAt ? (
                <time
                  dateTime={row.publishedAt.toISOString()}
                  className="hidden shrink-0 font-mono text-xs tabular text-ink-muted sm:block"
                >
                  {dateFormat.format(row.publishedAt)}
                </time>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RecentSkeleton() {
  return (
    <ul
      className="divide-y divide-line rounded-xl border border-line bg-surface-raised shadow-sm"
      aria-hidden
    >
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index} className="flex items-center gap-3 px-4 py-3">
          <span className="skeleton size-[18px] shrink-0" />
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="skeleton block h-4 w-40 max-w-full" />
            <span className="skeleton block h-3 w-64 max-w-full" />
          </span>
        </li>
      ))}
    </ul>
  );
}

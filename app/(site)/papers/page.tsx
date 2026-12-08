import { ArrowDown, CaretLeft, CaretRight } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { type PapersRow, PapersExplorer, PapersTable, type PlaceGroup } from "@/components/site/papers-explorer";
import { filesSummary } from "@/components/site/resource-meta";
import { EmptyState, NumTh, TableSkeleton, Th } from "@/components/ui/table";
import {
  EXPLORE_PAGE_SIZE,
  type ExploreFilters,
  type ExploreSort,
  exploreHref,
  hasActiveFilters,
  papersHref,
  parseExploreParams,
} from "@/lib/catalog/explore";
import { resourceHref, subjectPathOf } from "@/lib/catalog/paths";
import { listResourcePage, listResourceYears, listSchoolClasses, listUniversities } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";
import { cn } from "@/lib/utils";

const description = "Every published question paper and note in one table. Filter by university, program, class, kind or year.";

export async function generateMetadata({ searchParams }: PageProps<"/papers">): Promise<Metadata> {
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title: "Papers and notes",
    description,
    alternates: { canonical: papersHref },
    // Filtered and paged views are the same content in another order.
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default function PapersPage({ searchParams }: PageProps<"/papers">) {
  return (
    <SitePage crumbs={[{ label: "Papers and notes" }]}>
      <PageTitle title="Papers and notes" description={description} />
      <Suspense fallback={<ExplorerSkeleton />}>
        <Explorer searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

async function Explorer({ searchParams }: { searchParams: PageProps<"/papers">["searchParams"] }) {
  const filters = parseExploreParams(await searchParams);
  const [page, years, universities, classes] = await Promise.all([
    listResourcePage(filters),
    listResourceYears(),
    listUniversities(),
    listSchoolClasses(),
  ]);

  const places: PlaceGroup[] = [
    ...universities.map((university) => {
      const short = university.shortName ?? university.name;
      return {
        label: university.name,
        options: [
          { value: `u/${university.slug}`, label: `All of ${short}` },
          ...university.programs.map((program) => ({
            value: `u/${university.slug}/${program.slug}`,
            label: `${short} · ${program.shortName ?? program.name}`,
          })),
        ],
      };
    }),
    ...(classes.length
      ? [{ label: "School", options: classes.map((schoolClass) => ({ value: `class/${schoolClass.slug}`, label: schoolClass.name })) }]
      : []),
  ];

  return (
    <PapersExplorer filters={filters} places={places} years={years}>
      <Results filters={filters} rows={page.rows} total={page.total} />
    </PapersExplorer>
  );
}

type Row = Awaited<ReturnType<typeof listResourcePage>>["rows"][number];

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

function Results({ filters, rows, total }: { filters: ExploreFilters; rows: Row[]; total: number }) {
  if (total === 0) {
    return hasActiveFilters(filters) ? (
      <EmptyState
        title="No papers or notes match"
        description="Try another year or place, or fewer words in the search."
        action={
          <Link href={papersHref} className="text-sm font-medium text-accent hover:underline">
            Clear filters
          </Link>
        }
      />
    ) : (
      <EmptyState title="Nothing published yet" description="Papers and notes will show up here once they are added." />
    );
  }

  const pageCount = Math.max(1, Math.ceil(total / EXPLORE_PAGE_SIZE));
  if (rows.length === 0) {
    return (
      <EmptyState
        title={`Page ${filters.page} is past the end`}
        description={`There ${pageCount === 1 ? "is 1 page" : `are ${pageCount} pages`} of results.`}
        action={
          <Link href={exploreHref(filters, { page: 1 })} className="text-sm font-medium text-accent hover:underline">
            Go to the first page
          </Link>
        }
      />
    );
  }

  const from = (filters.page - 1) * EXPLORE_PAGE_SIZE + 1;
  const to = from + rows.length - 1;
  const items: PapersRow[] = rows.flatMap((row) => {
    const path = subjectPathOf(row);
    if (!path) return [];
    return [
      {
        id: row.id,
        key: row.id,
        href: resourceHref(path, row.slug),
        title: row.title,
        subjectName: row.subject.name,
        filesSummary: filesSummary(row.files),
        files: row.files.map(({ id, kind, url, name, sizeBytes, width, height }) => ({
          id,
          kind,
          url,
          name,
          sizeBytes,
          width,
          height,
        })),
        kind: row.kind === "note" ? "note" : "paper",
        subjectCode: row.subject.code,
        where: whereLabel(row),
        year: row.year,
        viewCount: row.viewCount,
        downloadCount: row.downloadCount,
        added: row.publishedAt ? { iso: row.publishedAt.toISOString(), text: dateFormat.format(row.publishedAt) } : null,
      },
    ];
  });

  return (
    <PapersTable
      rows={items}
      head={
        <thead>
          <tr>
            <Th>Title</Th>
            <Th className="w-20">Kind</Th>
            <Th>Subject</Th>
            <Th className="hidden lg:table-cell">Where</Th>
            <SortTh filters={filters} sort="year" className="w-20">
              Year
            </SortTh>
            <SortTh filters={filters} sort="views" className="w-20">
              Views
            </SortTh>
            <SortTh filters={filters} sort="downloads" className="w-24">
              Downloads
            </SortTh>
            <SortTh filters={filters} sort="added" className="w-32">
              Added
            </SortTh>
          </tr>
        </thead>
      }
      footer={
        <>
          <span className="tabular" role="status">
            {from}–{to} of {total} {total === 1 ? "item" : "items"}
          </span>
          <Pager filters={filters} pageCount={pageCount} />
        </>
      }
    />
  );
}

/** "PU · BCA · Semester 1" or "Class 10". */
function whereLabel(row: Row) {
  if (row.schoolClass) return row.schoolClass.name;
  return [
    row.university?.shortName ?? row.university?.name,
    row.program?.shortName ?? row.program?.name,
    row.program && row.subject.term !== null ? termLabel(row.program.termSystem, row.subject.term) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A number column header that sorts the table by it (newest or biggest first). */
function SortTh({
  filters,
  sort,
  className,
  children,
}: {
  filters: ExploreFilters;
  sort: ExploreSort;
  className?: string;
  children: ReactNode;
}) {
  const active = filters.sort === sort;
  return (
    <NumTh className={className} aria-sort={active ? "descending" : undefined}>
      <Link
        href={exploreHref(filters, { sort, page: 1 })}
        scroll={false}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm transition-colors hover:text-ink",
          active && "text-ink",
        )}
      >
        {active ? <ArrowDown size={12} aria-hidden /> : null}
        {children}
      </Link>
    </NumTh>
  );
}

const pagerButton =
  "inline-flex size-7 items-center justify-center rounded-md border border-line-strong bg-paper text-ink-soft";

function Pager({ filters, pageCount }: { filters: ExploreFilters; pageCount: number }) {
  const prev = filters.page > 1 ? exploreHref(filters, { page: filters.page - 1 }) : null;
  const next = filters.page < pageCount ? exploreHref(filters, { page: filters.page + 1 }) : null;
  return (
    <nav aria-label="Pages" className="flex items-center gap-2">
      <span className="tabular">
        Page {filters.page} of {pageCount}
      </span>
      <PagerLink href={prev} label="Previous page">
        <CaretLeft size={14} aria-hidden />
      </PagerLink>
      <PagerLink href={next} label="Next page">
        <CaretRight size={14} aria-hidden />
      </PagerLink>
    </nav>
  );
}

function PagerLink({ href, label, children }: { href: Route | null; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <span aria-disabled className={cn(pagerButton, "opacity-40")}>
        {children}
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <Link href={href} className={cn(pagerButton, "transition-colors hover:bg-sunken hover:text-ink")} aria-label={label}>
      {children}
    </Link>
  );
}

function ExplorerSkeleton() {
  return (
    <div aria-hidden>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="skeleton block h-8 w-72 max-w-full rounded-md" />
        <span className="skeleton hidden h-8 w-24 rounded-md sm:block" />
        <span className="skeleton hidden h-8 w-32 rounded-md sm:block" />
      </div>
      <TableSkeleton rows={8} columns={6} />
    </div>
  );
}

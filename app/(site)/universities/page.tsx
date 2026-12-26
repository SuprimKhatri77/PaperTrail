import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { HoverGlide } from "@/components/ui/hover-glide";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Bone, ToolbarSkeleton } from "@/components/ui/skeletons";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, rowLinkClasses } from "@/components/ui/table";
import { pageUrls } from "@/components/site/page-meta";
import { programHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listProgramLabels, listUniversityPage, sumCounts } from "@/lib/catalog/queries";
import { pageParam, param, type SearchParams } from "@/lib/list-params";
import { cn } from "@/lib/utils";

const description =
  "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = {
  title: "Universities",
  description,
  ...pageUrls(universitiesHref, { ownCard: true }),
};

export default function UniversitiesPage({ searchParams }: PageProps<"/universities">) {
  return (
    <SitePage crumbs={[{ label: "Universities" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="Universities" description={description} />
      <Suspense
        fallback={
          <>
            <ToolbarSkeleton placeholder="Search by university or program" filters={["Program"]} />
            <ListSkeleton rows={4} />
          </>
        }
      >
        <Universities searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

/** One page of universities, searched and filtered on the server from the URL. */
async function Universities({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = param(params, "q");
  const program = param(params, "program");
  const page = pageParam(params);
  const [{ rows, total }, labels, counts] = await Promise.all([
    listUniversityPage({ q, program, page }),
    listProgramLabels(),
    getCatalogCounts(),
  ]);

  if (total === 0 && !q && !program) {
    return (
      <EmptyState
        title="No universities yet"
        description="Universities and their courses will show up here once they are added."
      />
    );
  }

  return (
    <>
      <ListToolbar
        params={params}
        total={total}
        noun={["university", "universities"]}
        placeholder="Search by university or program"
        filters={[
          {
            key: "program",
            label: "Program",
            allLabel: "Any program",
            // Programs by short name: "BCA" is offered by several universities.
            options: labels.map((label) => ({ value: label, label })),
          },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="No universities match" description="Try fewer words, or another program." />
      ) : (
        <UniversityList rows={rows} counts={counts} program={program} />
      )}
      <Pagination pathname={universitiesHref} params={params} page={page} total={total} />
    </>
  );
}

type UniversityRow = Awaited<ReturnType<typeof listUniversityPage>>["rows"][number];
type CatalogCounts = Awaited<ReturnType<typeof getCatalogCounts>>;

/** Programs shown on a row before "+N more": the rest are on the university's page. */
const SHOWN_PROGRAMS = 4;

/**
 * One list for every screen size, in the landing's catalog language: each university with papers gets a row (name,
 * location, its programs that have papers, the counts on the right), and the whole row opens it. Universities with
 * nothing yet don't get rows of zeros: they are one quiet "Coming soon" line under the list. The query already
 * sorts universities with papers first.
 */
function UniversityList({ rows, counts, program }: { rows: UniversityRow[]; counts: CatalogCounts; program: string }) {
  const withPapers = rows.filter((university) => university.items > 0);
  // When nothing on this page has papers yet (a search, or a new catalog), they all get rows rather than one line.
  const filled = withPapers.length ? withPapers : rows;
  const empty = withPapers.length ? rows.filter((university) => university.items === 0) : [];
  return (
    <>
      {filled.length ? (
        <HoverGlide items="li[data-row]">
          <ul className="divide-y divide-line border-b border-line">
            {filled.map((university) => {
              const totals = sumCounts(university.programs.map((item) => counts.programs[item.id]));
              const label = (item: UniversityRow["programs"][number]) => item.shortName ?? item.name;
              // Programs with papers or notes, the filtered one first; the others wait on the university's page.
              const withFiles = university.programs
                .filter((item) => {
                  const place = counts.programs[item.id];
                  return place && place.papers + place.notes > 0;
                })
                .sort((a, b) => Number(label(b) === program) - Number(label(a) === program));
              const shown = (withFiles.length ? withFiles : university.programs).slice(0, SHOWN_PROGRAMS);
              const more = university.programs.length - shown.length;
              return (
                <li
                  key={university.id}
                  data-row
                  className="relative grid gap-x-8 gap-y-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_11rem] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex min-w-0 items-baseline gap-2">
                      <Link
                        href={universityHref(university.slug)}
                        className={cn(rowLinkClasses, "truncate text-[15px]")}
                      >
                        {university.name}
                      </Link>
                      {university.shortName ? (
                        <span className="shrink-0 font-mono text-xs text-ink-muted">{university.shortName}</span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                      {[
                        university.location,
                        `${university.programs.length} ${university.programs.length === 1 ? "program" : "programs"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1.5 text-[13px]">
                    {shown.map((item) => (
                      // Above the row link's overlay, so each program is its own link.
                      <Link
                        key={item.id}
                        href={programHref(university.slug, item.slug)}
                        className="relative z-10 inline-flex items-center gap-1.5 text-ink-soft transition-colors hover:text-ink"
                      >
                        <span aria-hidden className="size-1 shrink-0 rounded-full bg-ink/40" />
                        {label(item)}
                      </Link>
                    ))}
                    {more > 0 ? (
                      <span className="font-mono text-[11px] text-ink-muted">
                        {shown.length ? `+${more} more` : `${more} ${more === 1 ? "program" : "programs"}`}
                      </span>
                    ) : null}
                  </div>
                  <p className="tabular flex items-baseline gap-2 font-mono text-[11px] whitespace-nowrap text-ink-muted sm:flex-col sm:items-end sm:gap-0.5 sm:text-right">
                    {university.items === 0 ? (
                      <span>No papers yet</span>
                    ) : (
                      <>
                        <span className="text-[13px] text-ink">
                          {totals.papers} {totals.papers === 1 ? "paper" : "papers"}
                        </span>
                        <span>
                          {totals.notes} {totals.notes === 1 ? "note" : "notes"} · {totals.subjects}{" "}
                          {totals.subjects === 1 ? "subject" : "subjects"}
                        </span>
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </HoverGlide>
      ) : null}
      {empty.length ? (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5 border-b border-line px-4 py-3.5 text-[13px]">
          <span className="font-mono text-[11px] text-ink-muted">Papers coming soon</span>
          {empty.map((university) => (
            <Link
              key={university.id}
              href={universityHref(university.slug)}
              className="text-ink-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink"
            >
              {university.name}
            </Link>
          ))}
        </div>
      ) : null}
    </>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <ul aria-hidden className="divide-y divide-line border-b border-line">
      {Array.from({ length: rows }, (_, index) => (
        <li
          key={index}
          className="grid gap-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_11rem] sm:items-center sm:gap-x-8"
        >
          <span className="grid gap-2">
            <Bone className="h-3.5 w-48" />
            <Bone className="h-2.5 w-36" />
          </span>
          <span className="flex gap-4">
            <Bone className="w-10" />
            <Bone className="w-10" />
            <Bone className="w-16" />
          </span>
          <span className="grid gap-2 sm:justify-items-end">
            <Bone className="h-3 w-16" />
            <Bone className="h-2.5 w-28" />
          </span>
        </li>
      ))}
    </ul>
  );
}

import type { Metadata, Route } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";

import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { Bone, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { SearchBox } from "@/components/site/search-box";
import { pageUrls } from "@/components/site/page-meta";
import { resourceKindLabel, withSubject } from "@/lib/catalog/resources";
import { searchCatalog } from "@/lib/catalog/search";
import { consumeSearch } from "@/lib/catalog/search-limit";
import { toSearchHits } from "@/lib/catalog/search-results";

const examples = ["bca semester 1", "microprocessor", "2024 fall", "cmp 214"];

async function readQuery(searchParams: PageProps<"/search">["searchParams"]) {
  const { q } = await searchParams;
  return (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 200) ?? "";
}

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const q = await readQuery(searchParams);
  return {
    title: q ? `“${q}” · Search` : "Search",
    // The share link and canonical leave the query out: results change, and search pages aren't indexed.
    ...pageUrls("/search"),
    robots: { index: false, follow: true },
  };
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <SitePage crumbs={[{ label: "Search" }]}>
      <PageTitle title="Search" description="Find a subject, past paper or note by name, course code or year." />
      <Suspense
        fallback={
          <>
            <ToolbarSkeleton placeholder="Subject, course code or year" count={false} />
            <PageBody>
              <Panel title="Subjects" description={<Bone className="h-2.5 w-16" />}>
                <TableSkeleton
                  columns={[
                    { label: "Subject", bar: "w-32" },
                    {
                      label: "Context",
                      className: "hidden md:table-cell",
                      cellClassName: "hidden md:table-cell",
                      bar: "w-36",
                    },
                    { label: "Papers", num: true, className: "w-20", bar: "w-5" },
                    { label: "Notes", num: true, className: "w-20", bar: "w-5" },
                  ]}
                  rows={4}
                  minWidth={560}
                />
              </Panel>
            </PageBody>
          </>
        }
      >
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

async function SearchContent({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const q = await readQuery(searchParams);
  // Same per-visitor cap as /api/search: only a query costs a search. Next also
  // prerenders this page with the query during client navigations, and drops
  // that render's fetches when it ends; waiting for the real request keeps the
  // limiter's Redis call out of it (it would log a false Redis outage).
  if (q) await connection();
  const limited = q ? !(await consumeSearch(await headers())).allowed : false;
  const hits = q && !limited ? toSearchHits(await searchCatalog(q)) : null;
  const total = hits ? hits.subjects.length + hits.resources.length : 0;

  return (
    <>
      <SearchBox q={q} />

      {hits && total > 0 ? (
        <p className="sr-only" role="status">
          {total} {total === 1 ? "result" : "results"} for “{q}”
        </p>
      ) : null}

      <div>
        {limited ? (
          <EmptyState
            title="Slow down, topper"
            description="You searched a lot in the last minute. Wait a moment, then try again."
          />
        ) : !hits ? (
          <EmptyState
            title="K herne?"
            description="Type a subject, course code or year to find papers and notes."
            action={<Examples />}
          />
        ) : total === 0 ? (
          <EmptyState
            title={`Kei bhetiyena for “${q}”`}
            description="Check the spelling, try the course code (like CMP 214), or search fewer words."
            action={<Examples />}
          />
        ) : (
          <PageBody>
            {hits.subjects.length ? (
              <Panel
                title="Subjects"
                description={`${hits.subjects.length} ${hits.subjects.length === 1 ? "match" : "matches"}`}
              >
                <DataTable minWidth={560}>
                  <thead>
                    <tr>
                      <Th>Subject</Th>
                      <Th className="hidden md:table-cell">Context</Th>
                      <NumTh className="w-20">Papers</NumTh>
                      <NumTh className="w-20">Notes</NumTh>
                    </tr>
                  </thead>
                  <tbody>
                    {hits.subjects.map((subject) => (
                      <Tr key={subject.id}>
                        <Td>
                          <Link href={subject.href as Route} className={rowLinkClasses}>
                            {subject.name}
                          </Link>
                          {subject.code ? (
                            <span className="ml-2 font-mono text-xs text-ink-muted">{subject.code}</span>
                          ) : null}
                        </Td>
                        <Td className="hidden max-w-80 text-ink-muted md:table-cell">
                          <span className="block truncate">{subject.context}</span>
                        </Td>
                        <NumTd>{subject.paperCount}</NumTd>
                        <NumTd>{subject.noteCount}</NumTd>
                      </Tr>
                    ))}
                  </tbody>
                </DataTable>
              </Panel>
            ) : null}
            {hits.resources.length ? (
              <Panel
                title="Papers and notes"
                description={`${hits.resources.length} ${hits.resources.length === 1 ? "match" : "matches"}`}
              >
                <DataTable minWidth={560}>
                  <thead>
                    <tr>
                      <Th>Title</Th>
                      <Th className="hidden md:table-cell">Context</Th>
                      <Th>Kind</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {hits.resources.map((resource) => (
                      <Tr key={resource.id}>
                        <Td className="max-w-72">
                          <Link href={resource.href as Route} className={rowLinkClasses}>
                            <span className="block truncate">
                              {resource.subject ? withSubject(resource.subject, resource.title) : resource.title}
                            </span>
                          </Link>
                        </Td>
                        <Td className="hidden max-w-80 text-ink-muted md:table-cell">
                          <span className="block truncate">
                            {[resource.subject, resource.context].filter(Boolean).join(" · ")}
                          </span>
                        </Td>
                        <Td>
                          <Badge>
                            {resource.kind === "question_paper" ? "Paper" : resourceKindLabel[resource.kind]}
                          </Badge>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </DataTable>
              </Panel>
            ) : null}
          </PageBody>
        )}
      </div>
    </>
  );
}

function Examples() {
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {examples.map((example) => (
        <li key={example}>
          <Link
            href={`/search?q=${encodeURIComponent(example)}` as Route}
            className="inline-block rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-xs text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            {example}
          </Link>
        </li>
      ))}
    </ul>
  );
}

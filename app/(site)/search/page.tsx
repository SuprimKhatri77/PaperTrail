import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { searchCatalog } from "@/lib/catalog/search";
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
    robots: { index: false, follow: true },
  };
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <SitePage crumbs={[{ label: "Search" }]}>
      <Suspense
        fallback={
          <>
            <PageTitle title="Search" />
            <TableSkeleton rows={4} columns={3} />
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
  const hits = q ? toSearchHits(await searchCatalog(q)) : null;
  const total = hits ? hits.subjects.length + hits.resources.length : 0;

  return (
    <>
      <PageTitle
        title="Search"
        description="Find a subject, past paper or note by name, course code or year."
      />

      <form action="/search" role="search" className="flex items-center gap-2 border-b border-line px-4 py-2">
        <label htmlFor="search-q" className="sr-only">
          Search papers and notes
        </label>
        <div className="relative w-full max-w-md min-w-0">
          <MagnifyingGlass
            size={14}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-faint"
          />
          <input
            id="search-q"
            type="search"
            name="q"
            defaultValue={q}
            autoFocus={!q}
            autoComplete="off"
            placeholder="Subject, course code or year"
            className="h-8 w-full rounded-md border border-line-strong bg-paper pr-3 pl-8 font-mono text-xs text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ink-faint hover:border-ink/30 focus-visible:border-ink/40 focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:outline-none"
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {hits && total > 0 ? (
        <p className="sr-only" role="status">
          {total} {total === 1 ? "result" : "results"} for “{q}”
        </p>
      ) : null}

      <div>
        {!hits ? (
          <EmptyState
            title="Search the catalog"
            description="Type a subject, course code or year to find papers and notes."
            action={<Examples />}
          />
        ) : total === 0 ? (
          <EmptyState
            title={`No matches for “${q}”`}
            description="Check the spelling, try the course code (like CMP 214), or search fewer words."
            action={<Examples />}
          />
        ) : (
          <PageBody>
            {hits.subjects.length ? (
              <Panel title="Subjects" description={`${hits.subjects.length} ${hits.subjects.length === 1 ? "match" : "matches"}`}>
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
              <Panel title="Papers and notes" description={`${hits.resources.length} ${hits.resources.length === 1 ? "match" : "matches"}`}>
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
                            <span className="block truncate">{resource.title}</span>
                          </Link>
                        </Td>
                        <Td className="hidden max-w-80 text-ink-muted md:table-cell">
                          <span className="block truncate">
                            {[resource.subject, resource.context].filter(Boolean).join(" · ")}
                          </span>
                        </Td>
                        <Td>
                          <Badge>{resource.kind === "note" ? "Note" : "Paper"}</Badge>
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

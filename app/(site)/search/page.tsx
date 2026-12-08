import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, Section, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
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
        className="mb-4"
      />

      <form action="/search" role="search" className="flex gap-2">
        <label htmlFor="search-q" className="sr-only">
          Search papers and notes
        </label>
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlass
            size={15}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
          />
          <input
            id="search-q"
            type="search"
            name="q"
            defaultValue={q}
            autoFocus={!q}
            autoComplete="off"
            placeholder="Subject, course code or year"
            className="h-9 w-full rounded-md border border-line-strong bg-surface-raised pr-3 pl-9 text-[13px] text-ink shadow-sm transition-[border-color,box-shadow] duration-150 placeholder:text-ink-muted hover:border-ink/30 focus-visible:border-ink focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:outline-none"
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {hits && total > 0 ? (
        <p className="mt-3 text-[13px] text-ink-muted" role="status">
          {total} {total === 1 ? "result" : "results"} for “{q}”
        </p>
      ) : null}

      <div className="mt-6">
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
          <>
            {hits.subjects.length ? (
              <Section title="Subjects">
                <DataTable minWidth={560}>
                  <thead>
                    <tr>
                      <Th>Subject</Th>
                      <Th className="hidden md:table-cell">Context</Th>
                      <Th className="text-right">Papers</Th>
                      <Th className="text-right">Notes</Th>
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
              </Section>
            ) : null}
            {hits.resources.length ? (
              <Section title="Papers and notes">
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
              </Section>
            ) : null}
          </>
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

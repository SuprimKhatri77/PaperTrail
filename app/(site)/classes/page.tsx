import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { pageUrls } from "@/components/site/page-meta";
import { classesHref, classHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listClassPage, noCounts } from "@/lib/catalog/queries";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

const description = "Question papers and notes for school classes, organised by subject.";

export const metadata: Metadata = { title: "School classes", description, ...pageUrls(classesHref, { ownCard: true }) };

export default function ClassesPage({ searchParams }: PageProps<"/classes">) {
  return (
    <SitePage crumbs={[{ label: "School" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="School classes" description={description} />
      <Suspense
        fallback={
          <>
            <ToolbarSkeleton placeholder="Search classes" />
            <TableSkeleton
              columns={[
                { label: "Class", bar: "w-16" },
                { label: "Subjects", num: true, className: "w-24", bar: "w-4" },
                { label: "Papers", num: true, className: "w-24", bar: "w-5" },
                { label: "Notes", num: true, className: "w-24", bar: "w-4" },
              ]}
              rows={4}
              minWidth={480}
            />
          </>
        }
      >
        <Classes searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

/** One page of classes, searched on the server from the URL. */
async function Classes({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = param(params, "q");
  const page = pageParam(params);
  const [{ rows, total }, counts] = await Promise.all([listClassPage({ q, page }), getCatalogCounts()]);

  if (total === 0 && !q) {
    return (
      <EmptyState
        title="No classes yet"
        description="School classes and their subjects will show up here once they are added."
      />
    );
  }

  return (
    <>
      <ListToolbar params={params} total={total} noun={["class", "classes"]} placeholder="Search classes" />
      {rows.length === 0 ? (
        <EmptyState title="No classes match" description="Try another word, like 10 or 12." />
      ) : (
        <DataTable minWidth={480}>
          <thead>
            <tr>
              <Th>Class</Th>
              <NumTh className="w-24">Subjects</NumTh>
              <NumTh className="w-24">Papers</NumTh>
              <NumTh className="w-24">Notes</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((schoolClass) => {
              const place = counts.classes[schoolClass.id] ?? noCounts;
              return (
                <Tr key={schoolClass.id}>
                  <Td>
                    <Link href={classHref(schoolClass.slug)} className={rowLinkClasses}>
                      {schoolClass.name}
                    </Link>
                    {schoolClass.items === 0 ? <Badge className="ml-3 text-ink-muted">No papers yet</Badge> : null}
                  </Td>
                  <NumTd>{place.subjects}</NumTd>
                  <NumTd>{place.papers}</NumTd>
                  <NumTd>{place.notes}</NumTd>
                </Tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={classesHref} params={params} page={page} total={total} />
    </>
  );
}

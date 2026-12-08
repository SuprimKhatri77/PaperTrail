import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { classHref } from "@/lib/catalog/paths";
import { listSchoolClasses } from "@/lib/catalog/queries";

const description = "Question papers and notes for school classes, organised by subject.";

export const metadata: Metadata = { title: "School classes", description };

export default function ClassesPage() {
  return (
    <SitePage crumbs={[{ label: "School" }]}>
      <PageTitle title="School classes" description={description} />
      <Suspense fallback={<TableSkeleton rows={4} columns={2} />}>
        <Classes />
      </Suspense>
    </SitePage>
  );
}

async function Classes() {
  const classes = await listSchoolClasses();
  if (classes.length === 0) {
    return (
      <EmptyState
        title="No classes yet"
        description="School classes and their subjects will show up here once they are added."
      />
    );
  }

  return (
    <FilterTable total={classes.length} noun={["class", "classes"]} placeholder="Filter classes">
    <DataTable minWidth={360}>
      <thead>
        <tr>
          <Th>Class</Th>
          <NumTh className="w-24">Subjects</NumTh>
        </tr>
      </thead>
      <tbody>
        {classes.map((schoolClass) => (
          <Tr key={schoolClass.id} data-search={schoolClass.name.toLowerCase()}>
            <Td>
              <Link href={classHref(schoolClass.slug)} className={rowLinkClasses}>
                {schoolClass.name}
              </Link>
            </Td>
            <NumTd>{schoolClass.subjectCount}</NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
    </FilterTable>
  );
}

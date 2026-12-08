import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { classHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listSchoolClasses, noCounts } from "@/lib/catalog/queries";

const description = "Question papers and notes for school classes, organised by subject.";

export const metadata: Metadata = { title: "School classes", description };

export default function ClassesPage() {
  return (
    <SitePage crumbs={[{ label: "School" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="School classes" description={description} />
      <Suspense fallback={<TableSkeleton rows={4} columns={4} />}>
        <Classes />
      </Suspense>
    </SitePage>
  );
}

async function Classes() {
  const [classes, counts] = await Promise.all([listSchoolClasses(), getCatalogCounts()]);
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
        {classes.map((schoolClass) => (
          <Tr key={schoolClass.id} data-search={schoolClass.name.toLowerCase()}>
            <Td>
              <Link href={classHref(schoolClass.slug)} className={rowLinkClasses}>
                {schoolClass.name}
              </Link>
            </Td>
            <NumTd>{schoolClass.subjectCount}</NumTd>
            <NumTd>{(counts.classes[schoolClass.id] ?? noCounts).papers}</NumTd>
            <NumTd>{(counts.classes[schoolClass.id] ?? noCounts).notes}</NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
    </FilterTable>
  );
}

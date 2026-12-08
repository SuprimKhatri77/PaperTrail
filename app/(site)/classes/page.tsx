import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  ClassGrid,
  ClassGridSkeleton,
  ClassesEmpty,
} from "@/components/site/class-grid";
import { PageHeading, SitePage } from "@/components/site/page";
import { listSchoolClasses } from "@/lib/catalog/queries";

const description =
  "Question papers and notes for school classes, organised by subject.";

export const metadata: Metadata = { title: "School classes", description };

export default function ClassesPage() {
  return (
    <SitePage>
      <PageHeading title="School classes" description={description} />
      <Suspense fallback={<ClassGridSkeleton />}>
        <Classes />
      </Suspense>
    </SitePage>
  );
}

async function Classes() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const classes = await listSchoolClasses();
  if (classes.length === 0) return <ClassesEmpty />;
  return <ClassGrid classes={classes} />;
}

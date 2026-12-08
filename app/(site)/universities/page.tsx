import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { PageHeading, SitePage } from "@/components/site/page";
import {
  UniversitiesEmpty,
  UniversityGrid,
  UniversityGridSkeleton,
} from "@/components/site/university-card";
import { listUniversities } from "@/lib/catalog/queries";

const description =
  "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = { title: "Universities", description };

export default function UniversitiesPage() {
  return (
    <SitePage>
      <PageHeading title="Universities" description={description} />
      <Suspense fallback={<UniversityGridSkeleton />}>
        <Universities />
      </Suspense>
    </SitePage>
  );
}

async function Universities() {
  // WORKAROUND: prerendering a page that reads the remote cache hangs the
  // build (60s page timeout), so defer the read to request time.
  await connection();
  const universities = await listUniversities();
  if (universities.length === 0) return <UniversitiesEmpty />;
  return <UniversityGrid universities={universities} />;
}

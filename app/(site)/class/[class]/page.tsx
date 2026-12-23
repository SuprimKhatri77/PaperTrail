import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { TreeSubjectsSeed } from "@/components/shell/catalog-tree";
import { classBranches } from "@/components/shell/tree-seed";
import { formatCompact } from "@/components/site/dashboard";
import { PageTitle, SitePage, StatStrip } from "@/components/site/page";
import { pageUrls } from "@/components/site/page-meta";
import { activityRail, SitePageSkeleton, SubjectTableSkeleton } from "@/components/site/skeletons";
import { PlaceActivity } from "@/components/site/rail";
import { SubjectTable } from "@/components/site/subject-list";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/table";
import { classesHref, classHref, subjectHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getSchoolClass, noCounts } from "@/lib/catalog/queries";
import type { SearchParams } from "@/lib/list-params";

export async function generateMetadata({ params }: PageProps<"/class/[class]">): Promise<Metadata> {
  const { class: slug } = await params;
  const schoolClass = await getSchoolClass(slug);
  if (!schoolClass) notFound();
  return {
    title: `${schoolClass.name} question papers and notes`,
    description: `Past question papers and notes for every ${schoolClass.name} subject, sorted by exam year.`,
    ...pageUrls(classHref(schoolClass.slug)),
  };
}

export default function ClassPage({ params, searchParams }: PageProps<"/class/[class]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton
          crumbs={[{ label: "School", href: classesHref }, null]}
          meta={1}
          stats={["Subjects", "Question papers", "Notes", "Views"]}
          rail={activityRail}
        >
          <SubjectTableSkeleton rows={6} />
        </SitePageSkeleton>
      }
    >
      <ClassDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ClassDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/class/[class]">["params"];
  searchParams: Promise<SearchParams>;
}) {
  const { class: slug } = await params;
  const query = await searchParams;
  const [schoolClass, counts] = await Promise.all([getSchoolClass(slug), getCatalogCounts()]);
  if (!schoolClass) notFound();

  const totals = counts.classes[schoolClass.id] ?? noCounts;
  const count = schoolClass.subjects.length;

  return (
    <SitePage
      crumbs={[{ label: "School", href: classesHref }, { label: schoolClass.name }]}
      rail={<PlaceActivity where={{ kind: "class", schoolClass: schoolClass.slug }} place={schoolClass.name} />}
    >
      <TreeSubjectsSeed branches={classBranches(schoolClass)} />
      <PageTitle
        title={schoolClass.name}
        description={schoolClass.description}
        meta={
          <Badge>
            {count} {count === 1 ? "subject" : "subjects"}
          </Badge>
        }
      />
      <StatStrip
        items={[
          { label: "Subjects", value: count },
          { label: "Question papers", value: formatCompact(totals.papers) },
          { label: "Notes", value: formatCompact(totals.notes) },
          { label: "Views", value: formatCompact(totals.views) },
        ]}
      />
      <SubjectTable
        params={query}
        subjects={schoolClass.subjects}
        hrefFor={(subject) => subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug })}
        empty={<EmptyState title="No subjects yet" description="No subjects have been added for this class yet." />}
      />
    </SitePage>
  );
}

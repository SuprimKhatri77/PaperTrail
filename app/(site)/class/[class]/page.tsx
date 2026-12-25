import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { TreeSubjectsSeed } from "@/components/shell/catalog-tree";
import { classBranches } from "@/components/shell/tree-seed";
import { formatCompact } from "@/components/site/dashboard";
import { PageTitle, SitePage, StatStrip } from "@/components/site/page";
import { pageUrls, placeRobots } from "@/components/site/page-meta";
import { activityRail, SitePageSkeleton, SubjectTableSkeleton } from "@/components/site/skeletons";
import { PlaceActivity } from "@/components/site/rail";
import { GroupedSubjectTable, type SubjectGroup, SubjectTable } from "@/components/site/subject-list";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/table";
import { classesHref, classHref, subjectHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getSchoolClass, noCounts } from "@/lib/catalog/queries";
import type { SearchParams } from "@/lib/list-params";

export async function generateMetadata({ params }: PageProps<"/class/[class]">): Promise<Metadata> {
  const { class: slug } = await params;
  const [schoolClass, counts] = await Promise.all([getSchoolClass(slug), getCatalogCounts()]);
  if (!schoolClass) notFound();
  return {
    title: `${schoolClass.name} old questions and notes`,
    description: `Old questions (past papers) and notes for every ${schoolClass.name} subject, sorted by exam year.`,
    ...pageUrls(classHref(schoolClass.slug), { ownCard: true }),
    robots: placeRobots(counts.classes[schoolClass.id]),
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
  const streamCount = schoolClass.streams.length;
  const hrefFor = (subject: { slug: string }) =>
    subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug });

  return (
    <SitePage
      crumbs={[{ label: "School", href: classesHref }, { label: schoolClass.name }]}
      bar={<CatalogBar place={{ kind: "class", schoolClass: schoolClass.slug }} />}
      rail={<PlaceActivity where={{ kind: "class", schoolClass: schoolClass.slug }} place={schoolClass.name} />}
    >
      <TreeSubjectsSeed branches={classBranches(schoolClass)} />
      <PageTitle
        title={schoolClass.name}
        description={schoolClass.description}
        meta={
          <>
            <Badge>
              {count} {count === 1 ? "subject" : "subjects"}
            </Badge>
            {streamCount > 0 ? (
              <Badge>
                {streamCount} {streamCount === 1 ? "stream" : "streams"}
              </Badge>
            ) : null}
          </>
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
      {streamCount > 0 && count > 0 ? (
        <GroupedSubjectTable
          params={query}
          groups={streamGroups(schoolClass)}
          groupFilter={{ label: "Stream", allLabel: "All streams" }}
          hrefFor={hrefFor}
        />
      ) : (
        <SubjectTable
          params={query}
          subjects={schoolClass.subjects}
          hrefFor={hrefFor}
          empty={<EmptyState title="No subjects yet" description="No subjects have been added for this class yet." />}
        />
      )}
    </SitePage>
  );
}

type ClassWithStreams = NonNullable<Awaited<ReturnType<typeof getSchoolClass>>>;

/**
 * The subjects common to every stream (in none of them), then one band per
 * stream. Picking a stream keeps the common band, so the list shows all of
 * that stream's subjects. Subjects in several streams appear in each.
 */
function streamGroups({ streams, subjects }: ClassWithStreams): SubjectGroup[] {
  const common = subjects.filter((subject) => subject.streamIds.length === 0);
  return [
    ...(common.length > 0
      ? [
          {
            key: "_common",
            name: "Common to all streams",
            label: "Common to all streams",
            subjects: common,
            pinned: true,
          },
        ]
      : []),
    ...streams.map((stream) => ({
      key: stream.slug,
      name: stream.name,
      label: stream.name,
      subjects: subjects.filter((subject) => subject.streamIds.includes(stream.id)),
    })),
  ];
}

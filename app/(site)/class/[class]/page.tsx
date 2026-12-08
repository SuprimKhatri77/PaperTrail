import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTitle, SitePage, SitePageSkeleton } from "@/components/site/page";
import { SubjectTable, SubjectTableSkeleton } from "@/components/site/subject-list";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/table";
import { classesHref, subjectHref } from "@/lib/catalog/paths";
import { getSchoolClass } from "@/lib/catalog/queries";

export async function generateMetadata({
  params,
}: PageProps<"/class/[class]">): Promise<Metadata> {
  const { class: slug } = await params;
  const schoolClass = await getSchoolClass(slug);
  if (!schoolClass) notFound();
  return {
    title: schoolClass.name,
    description: `Question papers and notes for every ${schoolClass.name} subject.`,
  };
}

export default function ClassPage({ params }: PageProps<"/class/[class]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton>
          <SubjectTableSkeleton />
        </SitePageSkeleton>
      }
    >
      <ClassDetail params={params} />
    </Suspense>
  );
}

async function ClassDetail({ params }: { params: PageProps<"/class/[class]">["params"] }) {
  const { class: slug } = await params;
  const schoolClass = await getSchoolClass(slug);
  if (!schoolClass) notFound();

  const count = schoolClass.subjects.length;

  return (
    <SitePage crumbs={[{ label: "School", href: classesHref }, { label: schoolClass.name }]}>
      <PageTitle
        title={schoolClass.name}
        description={schoolClass.description}
        meta={
          <Badge>
            {count} {count === 1 ? "subject" : "subjects"}
          </Badge>
        }
      />
      <SubjectTable
        subjects={schoolClass.subjects}
        hrefFor={(subject) =>
          subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug })
        }
        empty={
          <EmptyState title="No subjects yet" description="No subjects have been added for this class yet." />
        }
      />
    </SitePage>
  );
}

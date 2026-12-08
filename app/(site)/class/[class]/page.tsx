import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeading, PageHeadingSkeleton, SitePage } from "@/components/site/page";
import { EmptyLine, SubjectList, SubjectListSkeleton } from "@/components/site/subject-list";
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
    <SitePage>
      <Suspense fallback={<ClassSkeleton />}>
        <ClassDetail params={params} />
      </Suspense>
    </SitePage>
  );
}

async function ClassDetail({ params }: { params: PageProps<"/class/[class]">["params"] }) {
  const { class: slug } = await params;
  const schoolClass = await getSchoolClass(slug);
  if (!schoolClass) notFound();

  return (
    <>
      <PageHeading
        crumbs={[{ label: "School", href: classesHref }, { label: schoolClass.name }]}
        title={schoolClass.name}
        description={schoolClass.description}
      />
      {schoolClass.subjects.length > 0 ? (
        <SubjectList
          subjects={schoolClass.subjects}
          hrefFor={(subject) =>
            subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug })
          }
        />
      ) : (
        <EmptyLine>No subjects have been added for this class yet.</EmptyLine>
      )}
    </>
  );
}

function ClassSkeleton() {
  return (
    <>
      <PageHeadingSkeleton />
      <SubjectListSkeleton />
    </>
  );
}

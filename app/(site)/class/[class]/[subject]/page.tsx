import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { subjectContextLabel } from "@/components/site/resource-meta";
import { SubjectViewSkeleton } from "@/components/site/skeletons";
import { SubjectView } from "@/components/site/subject-view";
import { getSubject, type SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/class/[class]/[subject]">;

async function pathOf(params: Props["params"]): Promise<SubjectPath> {
  const { class: schoolClass, subject } = await params;
  return { kind: "class", schoolClass, subject };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const subject = await getSubject(await pathOf(params));
  if (!subject) notFound();
  const context = subjectContextLabel(subject);
  return {
    title: `${subject.name} · ${context}`,
    description: `Question papers and notes for ${subject.name}, ${context}. Read them online or download.`,
  };
}

export default function SubjectPage({ params }: Props) {
  return (
    <Suspense fallback={<SubjectViewSkeleton kind="class" />}>
      <SubjectContent params={params} />
    </Suspense>
  );
}

async function SubjectContent({ params }: { params: Props["params"] }) {
  const path = await pathOf(params);
  const subject = await getSubject(path);
  if (!subject) notFound();
  return <SubjectView subject={subject} path={path} />;
}

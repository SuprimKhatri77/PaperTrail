import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { subjectMetadata } from "@/components/site/page-meta";
import { SubjectViewSkeleton } from "@/components/site/skeletons";
import { SubjectView } from "@/components/site/subject-view";
import { findMovedSubject, getSubject, type SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/u/[university]/[program]/[term]/[subject]">;

async function pathOf(params: Props["params"]): Promise<SubjectPath> {
  const { university, program, term, subject } = await params;
  return { kind: "program", university, program, term, subject };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = await pathOf(params);
  const subject = await getSubject(path);
  if (!subject) return gone(path);
  return subjectMetadata(subject);
}

/** An old address of a subject redirects (308) to where it lives now; anything else is a 404. */
async function gone(path: SubjectPath): Promise<never> {
  const moved = await findMovedSubject(path);
  if (moved) permanentRedirect(moved);
  notFound();
}

export default function SubjectPage({ params }: Props) {
  return (
    <Suspense fallback={<SubjectViewSkeleton kind="program" />}>
      <SubjectContent params={params} />
    </Suspense>
  );
}

async function SubjectContent({ params }: { params: Props["params"] }) {
  const path = await pathOf(params);
  const subject = await getSubject(path);
  if (!subject) return gone(path);
  return <SubjectView subject={subject} path={path} />;
}

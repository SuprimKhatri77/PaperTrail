import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { resourceMetadata } from "@/components/site/page-meta";
import { ResourceView } from "@/components/site/resource-view";
import { ResourceViewSkeleton } from "@/components/site/skeletons";
import { getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/u/[university]/[program]/[term]/[subject]/[resource]">;

async function pathOf(params: Props["params"]) {
  const { university, program, term, subject, resource } = await params;
  const path: SubjectPath = { kind: "program", university, program, term, subject };
  return { path, slug: resource };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path, slug } = await pathOf(params);
  const resource = await getResource(path, slug);
  if (!resource) notFound();
  return resourceMetadata(resource);
}

export default function ResourcePage({ params }: Props) {
  return (
    <Suspense fallback={<ResourceViewSkeleton kind="program" />}>
      <ResourceContent params={params} />
    </Suspense>
  );
}

async function ResourceContent({ params }: { params: Props["params"] }) {
  const { path, slug } = await pathOf(params);
  // Side by side: the subject's listing (for the rail) needs only the path.
  const [resource, siblings] = await Promise.all([getResource(path, slug), getSubject(path)]);
  if (!resource) notFound();
  return <ResourceView resource={resource} siblings={siblings} path={path} />;
}

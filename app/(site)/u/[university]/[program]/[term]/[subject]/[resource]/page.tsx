import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { resourceMetadata } from "@/components/site/page-meta";
import { ResourceView } from "@/components/site/resource-view";
import { ResourceViewSkeleton } from "@/components/site/skeletons";
import { findMovedResource, findMovedSubject, getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/u/[university]/[program]/[term]/[subject]/[resource]">;

async function pathOf(params: Props["params"]) {
  const { university, program, term, subject, resource } = await params;
  const path: SubjectPath = { kind: "program", university, program, term, subject };
  return { path, slug: resource };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path, slug } = await pathOf(params);
  const resource = await getResource(path, slug);
  if (!resource) return gone(path, slug);
  return resourceMetadata(resource);
}

/**
 * An old address of a paper redirects (308) to where it lives now, and so does a paper's address under an old
 * address of its subject (to the paper under the subject's new one, which redirects again if the paper moved too);
 * anything else is a 404.
 */
async function gone(path: SubjectPath, slug: string): Promise<never> {
  const moved = await findMovedResource(path, slug);
  if (moved) permanentRedirect(moved);
  const subject = await findMovedSubject(path);
  if (subject) permanentRedirect(`${subject}/${slug}` as Route);
  notFound();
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
  if (!resource) return gone(path, slug);
  return <ResourceView resource={resource} siblings={siblings} path={path} />;
}

import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { resourceMetadata } from "@/components/site/page-meta";
import { type ResourcePageData, ResourceView } from "@/components/site/resource-view";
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
  const place = pathOf(params);
  // Started here, not awaited: each part of the page awaits what it needs in its own boundary. Side by side:
  // the subject's listing (for the rail) needs only the path.
  return <ResourceView page={load(place)} siblings={place.then(({ path }) => getSubject(path))} kind="program" />;
}

/** The resource, or a redirect to where it moved, or the 404 page. */
async function load(place: ReturnType<typeof pathOf>): Promise<ResourcePageData> {
  const { path, slug } = await place;
  const resource = await getResource(path, slug);
  if (!resource) return gone(path, slug);
  return { resource, path };
}

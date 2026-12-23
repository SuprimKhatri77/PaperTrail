import { notFound } from "next/navigation";

import { resourceCard } from "@/components/site/page-meta";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { getResource } from "@/lib/catalog/queries";

export const alt = "The question paper's or note's subject, exam or unit, and course on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({
  params,
}: {
  params: PageProps<"/u/[university]/[program]/[term]/[subject]/[resource]">["params"];
}) {
  const { university, program, term, subject, resource } = await params;
  const found = await getResource({ kind: "program", university, program, term, subject }, resource);
  if (!found) notFound();
  return shareImage(resourceCard(found));
}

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
  params: PageProps<"/class/[class]/[subject]/[resource]">["params"];
}) {
  const { class: schoolClass, subject, resource } = await params;
  const found = await getResource({ kind: "class", schoolClass, subject }, resource);
  if (!found) notFound();
  return shareImage(resourceCard(found));
}

import { notFound } from "next/navigation";

import { canonicalSubjectPath, subjectCard } from "@/components/site/page-meta";
import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { subjectHref } from "@/lib/catalog/paths";
import { getSubject } from "@/lib/catalog/queries";

export const alt = "The subject, its course and how many question papers and notes it has on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({ params }: { params: PageProps<"/class/[class]/[subject]">["params"] }) {
  const { class: schoolClass, subject } = await params;
  const found = await getSubject({ kind: "class", schoolClass, subject });
  if (!found) notFound();
  const path = canonicalSubjectPath(found);
  const card = () => shareImage(subjectCard(found));
  return path ? screenshotOr(subjectHref(path), card) : card();
}

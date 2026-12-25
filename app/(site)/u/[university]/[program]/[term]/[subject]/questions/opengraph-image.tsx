import { notFound } from "next/navigation";

import { canonicalSubjectPath } from "@/components/site/page-meta";
import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { questionsCard } from "@/components/site/subject-questions-page";
import { questionsHref } from "@/lib/catalog/paths";
import { getSubject } from "@/lib/catalog/queries";

export const alt = "The subject's most repeated exam questions on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({
  params,
}: {
  params: PageProps<"/u/[university]/[program]/[term]/[subject]/questions">["params"];
}) {
  const { university, program, term, subject } = await params;
  const found = await getSubject({ kind: "program", university, program, term, subject });
  if (!found) notFound();
  const path = canonicalSubjectPath(found);
  const card = () => shareImage(questionsCard(found));
  return path ? screenshotOr(questionsHref(path), card) : card();
}

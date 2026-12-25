import { notFound } from "next/navigation";

import { placeFacts } from "@/components/site/page-meta";
import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { classHref } from "@/lib/catalog/paths";
import { getSchoolClass } from "@/lib/catalog/queries";

export const alt = "The class and how many question papers and notes it has on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({ params }: { params: PageProps<"/class/[class]">["params"] }) {
  const { class: slug } = await params;
  const schoolClass = await getSchoolClass(slug);
  if (!schoolClass) notFound();
  return screenshotOr(classHref(schoolClass.slug), () =>
    shareImage({
      eyebrow: "School",
      title: schoolClass.name,
      highlight: "Question papers and notes",
      facts: placeFacts(schoolClass.subjects),
    }),
  );
}

import { notFound } from "next/navigation";

import { plural } from "@/components/site/resource-meta";
import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getUniversity, sumCounts } from "@/lib/catalog/queries";

export const alt = "The university's name and how many programs, question papers and notes it has on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({ params }: { params: PageProps<"/u/[university]">["params"] }) {
  const { university: slug } = await params;
  const [university, counts] = await Promise.all([getUniversity(slug), getCatalogCounts()]);
  if (!university) notFound();
  const totals = sumCounts(university.programs.map((program) => counts.programs[program.id]));
  return screenshotOr(universityHref(university.slug), () =>
    shareImage({
      eyebrow: "University",
      title: university.name,
      highlight: university.shortName,
      context: university.location,
      facts: [
        plural(university.programs.length, "program"),
        plural(totals.papers, "question paper"),
        plural(totals.notes, "note"),
      ],
    }),
  );
}

import { notFound } from "next/navigation";

import { placeFacts } from "@/components/site/page-meta";
import { plural } from "@/components/site/resource-meta";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { getProgram } from "@/lib/catalog/queries";
import { programLevelLabel } from "@/lib/catalog/terms";

export const alt = "The program's name, its university and how many question papers and notes it has on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({ params }: { params: PageProps<"/u/[university]/[program]">["params"] }) {
  const { university, program: slug } = await params;
  const program = await getProgram(university, slug);
  if (!program) notFound();
  const [, papers, notes] = placeFacts(program.subjects);
  return shareImage({
    eyebrow: `${programLevelLabel[program.level]} program`,
    title: program.name,
    highlight: program.shortName,
    context: program.university.name,
    facts: [plural(program.termCount, program.termSystem), papers, notes],
  });
}

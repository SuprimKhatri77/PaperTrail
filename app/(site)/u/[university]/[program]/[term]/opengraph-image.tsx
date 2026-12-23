import { notFound } from "next/navigation";

import { placeFacts } from "@/components/site/page-meta";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { getProgram } from "@/lib/catalog/queries";
import { parseTermSlug, termLabel } from "@/lib/catalog/terms";

export const alt = "The program and semester or year, and how many question papers and notes it has on Hernehoraa";
export const size = shareImageSize;
export const contentType = shareImageType;

export default async function Image({ params }: { params: PageProps<"/u/[university]/[program]/[term]">["params"] }) {
  const { university, program: slug, term: termParam } = await params;
  const program = await getProgram(university, slug);
  if (!program) notFound();
  const term = parseTermSlug(program.termSystem, program.termCount, termParam);
  if (term === null) notFound();
  return shareImage({
    eyebrow: "Question papers and notes",
    title: `${program.shortName ?? program.name} ${termLabel(program.termSystem, term)}`,
    context: program.university.name,
    facts: placeFacts(program.subjects.filter((subject) => subject.term === term)),
  });
}

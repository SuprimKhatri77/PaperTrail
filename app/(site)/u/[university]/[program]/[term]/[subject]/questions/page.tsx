import type { Metadata } from "next";

import {
  loadQuestionsPage,
  questionsPageMetadata,
  SubjectQuestionsView,
} from "@/components/site/subject-questions-page";
import type { SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/u/[university]/[program]/[term]/[subject]/questions">;

async function pathOf(params: Props["params"]): Promise<SubjectPath> {
  const { university, program, term, subject } = await params;
  return { kind: "program", university, program, term, subject };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return questionsPageMetadata(await pathOf(params));
}

export default function SubjectQuestionsPage({ params }: Props) {
  return <SubjectQuestionsView page={pathOf(params).then(loadQuestionsPage)} kind="program" />;
}

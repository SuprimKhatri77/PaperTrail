import type { Metadata } from "next";

import {
  loadQuestionsPage,
  questionsPageMetadata,
  SubjectQuestionsView,
} from "@/components/site/subject-questions-page";
import type { SubjectPath } from "@/lib/catalog/queries";

type Props = PageProps<"/class/[class]/[subject]/questions">;

async function pathOf(params: Props["params"]): Promise<SubjectPath> {
  const { class: schoolClass, subject } = await params;
  return { kind: "class", schoolClass, subject };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return questionsPageMetadata(await pathOf(params));
}

export default function SubjectQuestionsPage({ params }: Props) {
  return <SubjectQuestionsView page={pathOf(params).then(loadQuestionsPage)} kind="class" />;
}

import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { resources, subjectQuestions, subjectQuestionSources } from "@/lib/db/schema";
import { sessionRank } from "./sessions";

/*
 * A subject's published questions for its public page: the ones asked again
 * and again in its past papers (with each exam they were asked in), and
 * practice questions suggested from the syllabus. Read inside getSubject's
 * cache, so they refresh with the catalog.
 */

export type PublicQuestionExam = {
  year: number;
  session: string;
  /** Its number in that paper, e.g. "3(b)". */
  label: string | null;
  /** The paper it is printed in, for a link to its page. */
  resourceSlug: string;
};

export type PublicQuestion = {
  id: string;
  text: string;
  topic: string | null;
  marks: number | null;
  exams: PublicQuestionExam[];
};

/** Asked in this many exams or more to count as repeated. */
export const REPEATED_MIN_EXAMS = 2;

export async function publishedQuestionsOf(subjectId: string) {
  const rows = await db
    .select({
      id: subjectQuestions.id,
      kind: subjectQuestions.kind,
      text: subjectQuestions.text,
      topic: subjectQuestions.topic,
      marks: subjectQuestions.marks,
      updatedAt: subjectQuestions.updatedAt,
    })
    .from(subjectQuestions)
    .where(and(eq(subjectQuestions.subjectId, subjectId), eq(subjectQuestions.status, "published")))
    .orderBy(asc(subjectQuestions.position), asc(subjectQuestions.createdAt));
  const repeatedIds = rows.filter((row) => row.kind === "repeated").map((row) => row.id);

  // Only exams in papers students can open: a hidden or draft paper's sittings don't count.
  const sources = repeatedIds.length
    ? await db
        .select({
          questionId: subjectQuestionSources.questionId,
          year: subjectQuestionSources.year,
          session: subjectQuestionSources.session,
          label: subjectQuestionSources.label,
          resourceSlug: resources.slug,
        })
        .from(subjectQuestionSources)
        .innerJoin(resources, eq(resources.id, subjectQuestionSources.resourceId))
        .where(and(inArray(subjectQuestionSources.questionId, repeatedIds), eq(resources.status, "published")))
    : [];
  const exams = new Map<string, PublicQuestionExam[]>();
  for (const { questionId, ...exam } of sources) {
    exams.set(questionId, [...(exams.get(questionId) ?? []), exam]);
  }

  const toPublic = ({ id, text, topic, marks }: (typeof rows)[number]): PublicQuestion => ({
    id,
    text,
    topic,
    marks,
    exams: (exams.get(id) ?? []).sort((a, b) => a.year - b.year || sessionRank(a.session) - sessionRank(b.session)),
  });
  // Most asked first; the admin's order among questions asked as often.
  const repeated = rows
    .filter((row) => row.kind === "repeated")
    .map(toPublic)
    .filter((question) => question.exams.length >= REPEATED_MIN_EXAMS)
    .map((question, index) => ({ question, index }))
    .sort((a, b) => b.question.exams.length - a.question.exams.length || a.index - b.index)
    .map(({ question }) => question);
  const practice = rows.filter((row) => row.kind === "practice").map(toPublic);
  // When the newest change to a published question was made (its questions page's "Updated"), as text: it's cached.
  const newest = Math.max(...rows.map((row) => row.updatedAt.getTime()));
  return { repeated, practice, updated: rows.length ? new Date(newest).toISOString() : null };
}

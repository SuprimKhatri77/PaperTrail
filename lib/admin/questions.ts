import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/lib/db";
import { resources, subjectQuestions, subjectQuestionSources, type SubjectQuestionKind } from "@/lib/db/schema";

/*
 * A subject's questions, for the admin's review screen and the MCP server's
 * publish tool: the two share these, so publishing works the same either way.
 * Only ever on one subject's questions: ids from another subject are ignored.
 */

export const questionStatus = z.enum(["draft", "published"]);
export type QuestionStatus = z.infer<typeof questionStatus>;

/** The admin form's limits, the same as the MCP server's draftQuestion. */
export const questionFields = z.object({
  text: z.string().trim().min(5, "Write the question (at least 5 characters)").max(4000),
  topic: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null)
    .nullable(),
  marks: z.number().int().min(1, "Marks run from 1 to 100").max(100, "Marks run from 1 to 100").nullable(),
});

/** The shared connection or a transaction, so a caller can log the change in the same transaction. */
type Executor = Pick<typeof db, "update">;

const ofSubject = (subjectId: string, ids: string[]) =>
  and(eq(subjectQuestions.subjectId, subjectId), inArray(subjectQuestions.id, ids));

/** Publishes questions or moves them back to drafts, as a paper's status does; returns how many changed. */
export async function setQuestionStatus(
  { subjectId, ids, status }: { subjectId: string; ids: string[]; status: QuestionStatus },
  executor: Executor = db,
) {
  if (!ids.length) return 0;
  const rows = await executor
    .update(subjectQuestions)
    .set({
      status,
      publishedAt: status === "published" ? new Date() : null,
    })
    .where(and(ofSubject(subjectId, ids), sql`${subjectQuestions.status} <> ${status}`))
    .returning({ id: subjectQuestions.id });
  return rows.length;
}

/** Deletes questions (and, by cascade, where they were asked); returns how many. */
export async function deleteQuestions({ subjectId, ids }: { subjectId: string; ids: string[] }) {
  if (!ids.length) return 0;
  const rows = await db
    .delete(subjectQuestions)
    .where(ofSubject(subjectId, ids))
    .returning({ id: subjectQuestions.id });
  return rows.length;
}

/** Changes one question's wording, topic or marks; false when it isn't this subject's. */
export async function updateQuestion({
  subjectId,
  id,
  ...fields
}: { subjectId: string; id: string } & z.output<typeof questionFields>) {
  const rows = await db
    .update(subjectQuestions)
    .set(fields)
    .where(ofSubject(subjectId, [id]))
    .returning({ id: subjectQuestions.id });
  return rows.length > 0;
}

export type AdminQuestionSource = {
  year: number;
  session: string;
  label: string | null;
  resourceId: string;
  paperTitle: string;
};

export type AdminQuestion = {
  id: string;
  kind: SubjectQuestionKind;
  status: QuestionStatus;
  text: string;
  topic: string | null;
  marks: number | null;
  sources: AdminQuestionSource[];
};

/** Every question of a subject, drafts included, in the subject's order, each with the exams it was asked in. */
export async function listSubjectQuestionsForAdmin(subjectId: string): Promise<AdminQuestion[]> {
  const [questions, sources] = await Promise.all([
    db
      .select({
        id: subjectQuestions.id,
        kind: subjectQuestions.kind,
        status: subjectQuestions.status,
        text: subjectQuestions.text,
        topic: subjectQuestions.topic,
        marks: subjectQuestions.marks,
      })
      .from(subjectQuestions)
      .where(eq(subjectQuestions.subjectId, subjectId))
      .orderBy(asc(subjectQuestions.kind), asc(subjectQuestions.position), asc(subjectQuestions.createdAt)),
    db
      .select({
        questionId: subjectQuestionSources.questionId,
        year: subjectQuestionSources.year,
        session: subjectQuestionSources.session,
        label: subjectQuestionSources.label,
        resourceId: subjectQuestionSources.resourceId,
        paperTitle: resources.title,
      })
      .from(subjectQuestionSources)
      .innerJoin(subjectQuestions, eq(subjectQuestions.id, subjectQuestionSources.questionId))
      .innerJoin(resources, eq(resources.id, subjectQuestionSources.resourceId))
      .where(eq(subjectQuestions.subjectId, subjectId))
      .orderBy(asc(subjectQuestionSources.year)),
  ]);
  const byQuestion = new Map<string, AdminQuestionSource[]>();
  for (const { questionId, ...source } of sources) {
    const list = byQuestion.get(questionId) ?? [];
    list.push(source);
    byQuestion.set(questionId, list);
  }
  return questions.map((question) => ({
    ...question,
    sources: (byQuestion.get(question.id) ?? []).sort(
      (a, b) => a.year - b.year || sessionRank(a.session) - sessionRank(b.session),
    ),
  }));
}

/** Within a year, Spring sits before Fall, and an old-course sitting after its new-course twin. */
function sessionRank(session: string) {
  const season = /spring/i.test(session) ? 0 : /fall/i.test(session) ? 2 : 4;
  return season + (/old/i.test(session) ? 1 : 0);
}

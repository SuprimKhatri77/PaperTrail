"use server";

import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import {
  deleteQuestions,
  questionFields,
  questionStatus,
  setQuestionStatus,
  updateQuestion,
} from "@/lib/admin/questions";

/* The review screen's writes to a subject's questions (lib/admin/questions.ts). */

const many = z.object({ subjectId: z.uuid(), ids: z.array(z.uuid()).min(1).max(500) });

/** Publish questions, or move them back to drafts: one or many at once. */
export const setQuestionsStatus = adminAction(
  z.intersection(many, z.object({ status: questionStatus })),
  async (input) => ({ changed: await setQuestionStatus(input) }),
);

export const deleteSubjectQuestions = adminAction(many, async (input) => ({ deleted: await deleteQuestions(input) }));

export const saveQuestion = adminAction(
  z.intersection(z.object({ subjectId: z.uuid(), id: z.uuid() }), questionFields),
  async (input) => {
    if (!(await updateQuestion(input))) throw new ActionError("This question no longer exists. Reload the page.");
    return null;
  },
);

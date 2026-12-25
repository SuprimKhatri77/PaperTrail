import "server-only";

import { and, asc, desc, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";

import { containsPattern, searchWords } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import {
  paperTexts,
  programs,
  resourceFiles,
  resources,
  schoolClasses,
  subjectQuestions,
  subjectQuestionSources,
  subjects,
  universities,
} from "@/lib/db/schema";
import { catalogTools } from "./catalog-tools";
import { editTools } from "./edit-tools";
import { defineTool, ToolError, type Tool } from "./protocol";

/*
 * The admin MCP server's tools (app/api/mcp). Reads are open to the agent;
 * writes touch paper text and draft questions, and (edit-tools.ts) fix the
 * catalog, publish questions when the admin asks and hide a paper, each
 * logged. Editing a published question and deleting stay in the admin panel.
 */

const readBy = "Claude (MCP)";
const uuid = z.uuid();

/**
 * "TU · BCA · Semester 3", "KU · BBA · Year 2" or "Class 10", as termLabel words it. A subject has a program
 * or a class, never both (subjects_single_parent). Not concat_ws on its own: with every part null it gives ''.
 */
const placeOf = sql<string>`case when ${subjects.programId} is not null then concat_ws(' · ',
    coalesce(${universities.shortName}, ${universities.name}), coalesce(${programs.shortName}, ${programs.name}),
    case ${programs.termSystem} when 'annual' then 'Year ' else 'Semester ' end || ${subjects.term}::text)
  else ${schoolClasses.name} end`;

function subjectRows() {
  return db
    .select({
      id: subjects.id,
      name: subjects.name,
      code: subjects.code,
      description: subjects.description,
      place: placeOf,
    })
    .from(subjects)
    .leftJoin(programs, eq(programs.id, subjects.programId))
    .leftJoin(universities, eq(universities.id, programs.universityId))
    .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId));
}

const countWhere = (condition: ReturnType<typeof sql>) => sql<number>`(${condition})::int`;

export const listSubjects = defineTool({
  name: "list_subjects",
  title: "Find subjects",
  description:
    "Finds subjects by words in their name, code, program, university or class (all words must match), e.g. " +
    '"TU BCA digital logic" or "class 10 science". Gives each subject\'s id, where it sits, how many question ' +
    "papers it has, how many of those already have saved text, and how many questions it has.",
  input: z.object({
    query: z
      .string()
      .max(200)
      .optional()
      .describe("Words to match; leave out to list the subjects with the most papers"),
    limit: z.number().int().min(1).max(50).default(20),
  }),
  annotations: { readOnlyHint: true },
  async run({ query, limit }) {
    const haystack = sql`concat_ws(' ', ${subjects.name}, ${subjects.code}, ${programs.name}, ${programs.shortName},
      ${universities.name}, ${universities.shortName}, ${schoolClasses.name})`;
    const words = searchWords(query ?? "");
    const papers = countWhere(
      sql`select count(*) from ${resources} where ${resources.subjectId} = ${subjects.id} and ${resources.kind} = 'question_paper'`,
    );
    const papersRead = countWhere(
      sql`select count(*) from ${resources} join ${paperTexts} on ${paperTexts.resourceId} = ${resources.id}
        where ${resources.subjectId} = ${subjects.id} and ${resources.kind} = 'question_paper'`,
    );
    const questions = (kind: "repeated" | "practice", status: "draft" | "published") =>
      countWhere(
        sql`select count(*) from ${subjectQuestions} where ${subjectQuestions.subjectId} = ${subjects.id}
          and ${subjectQuestions.kind} = ${kind} and ${subjectQuestions.status} = ${status}`,
      );
    const rows = await db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        place: placeOf,
        papers,
        papersRead,
        repeatedDraft: questions("repeated", "draft"),
        repeatedPublished: questions("repeated", "published"),
        practiceDraft: questions("practice", "draft"),
        practicePublished: questions("practice", "published"),
      })
      .from(subjects)
      .leftJoin(programs, eq(programs.id, subjects.programId))
      .leftJoin(universities, eq(universities.id, programs.universityId))
      .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
      .where(and(...words.map((word) => sql`${haystack} ilike ${containsPattern(word)}`)))
      .orderBy(desc(papers), asc(placeOf), asc(subjects.name))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      place: row.place,
      papers: row.papers,
      papersWithText: row.papersRead,
      questions: {
        repeated: { draft: row.repeatedDraft, published: row.repeatedPublished },
        practice: { draft: row.practiceDraft, published: row.practicePublished },
      },
    }));
  },
});

async function requireSubject(subjectId: string) {
  const [subject] = await subjectRows().where(eq(subjects.id, subjectId));
  if (!subject) throw new ToolError(`No subject with id ${subjectId}; find it with list_subjects.`);
  return subject;
}

export const getSubject = defineTool({
  name: "get_subject",
  title: "Read a subject",
  description:
    "One subject: its question papers and syllabus (each with its years, exam label, file links and whether its " +
    "text is saved) and its current questions, drafts and published. The files are scans: download each link and " +
    "read the pages. A paper's years run from yearFrom to year when one PDF holds several papers.",
  input: z.object({ subjectId: uuid }),
  annotations: { readOnlyHint: true },
  async run({ subjectId }) {
    const subject = await requireSubject(subjectId);
    const rows = await db
      .select({
        id: resources.id,
        kind: resources.kind,
        title: resources.title,
        year: resources.year,
        yearFrom: resources.yearFrom,
        examLabel: resources.examLabel,
        description: resources.description,
        status: resources.status,
        textSavedAt: paperTexts.updatedAt,
      })
      .from(resources)
      .leftJoin(paperTexts, eq(paperTexts.resourceId, resources.id))
      .where(and(eq(resources.subjectId, subjectId), inArray(resources.kind, ["question_paper", "syllabus"])))
      .orderBy(desc(resources.year), asc(resources.title));
    const files = rows.length
      ? await db
          .select({
            resourceId: resourceFiles.resourceId,
            url: resourceFiles.url,
            kind: resourceFiles.kind,
            mimeType: resourceFiles.mimeType,
            pageCount: resourceFiles.pageCount,
          })
          .from(resourceFiles)
          .where(
            inArray(
              resourceFiles.resourceId,
              rows.map((row) => row.id),
            ),
          )
          .orderBy(asc(resourceFiles.position))
      : [];
    const resource = (row: (typeof rows)[number]) => ({
      id: row.id,
      title: row.title,
      years: row.year === null ? null : { from: row.yearFrom ?? row.year, to: row.year },
      examLabel: row.examLabel,
      description: row.description,
      published: row.status === "published",
      textSaved: row.textSavedAt !== null,
      files: files
        .filter((file) => file.resourceId === row.id)
        .map(({ url, kind, mimeType, pageCount }) => ({ url, kind, mimeType, pageCount })),
    });
    return {
      id: subject.id,
      name: subject.name,
      code: subject.code,
      description: subject.description,
      place: subject.place,
      questionPapers: rows.filter((row) => row.kind === "question_paper").map(resource),
      syllabus: rows.filter((row) => row.kind === "syllabus").map(resource),
      questions: await questionsOf(subjectId),
    };
  },
});

async function questionsOf(subjectId: string) {
  const rows = await db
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
    .orderBy(asc(subjectQuestions.kind), asc(subjectQuestions.position), asc(subjectQuestions.createdAt));
  const sources = rows.length
    ? await db
        .select({
          questionId: subjectQuestionSources.questionId,
          resourceId: subjectQuestionSources.resourceId,
          year: subjectQuestionSources.year,
          session: subjectQuestionSources.session,
          label: subjectQuestionSources.label,
        })
        .from(subjectQuestionSources)
        .where(
          inArray(
            subjectQuestionSources.questionId,
            rows.map((row) => row.id),
          ),
        )
        .orderBy(asc(subjectQuestionSources.year), asc(subjectQuestionSources.session))
    : [];
  return rows.map((row) => ({
    ...row,
    askedIn: sources
      .filter((source) => source.questionId === row.id)
      .map(({ resourceId, year, session, label }) => ({ resourceId, year, session, label })),
  }));
}

/** A question paper or syllabus of any subject; throws for anything else. */
async function requireReadable(resourceId: string) {
  const [row] = await db
    .select({ id: resources.id, kind: resources.kind })
    .from(resources)
    .where(eq(resources.id, resourceId));
  if (!row) throw new ToolError(`No paper with id ${resourceId}; get_subject lists a subject's papers.`);
  if (row.kind === "note") throw new ToolError("That is a note; text is saved for question papers and syllabi only.");
  return row;
}

export const getPaperText = defineTool({
  name: "get_paper_text",
  title: "Read a paper's saved text",
  description: "The text saved for a question paper or syllabus (save_paper_text), so a scan is only read once.",
  input: z.object({ resourceId: uuid }),
  annotations: { readOnlyHint: true },
  async run({ resourceId }) {
    await requireReadable(resourceId);
    const [row] = await db.select().from(paperTexts).where(eq(paperTexts.resourceId, resourceId));
    if (!row)
      throw new ToolError("No text is saved for this paper yet: read its files and save it with save_paper_text.");
    return { resourceId, text: row.text, readBy: row.readBy, savedAt: row.updatedAt.toISOString() };
  },
});

export const savePaperText = defineTool({
  name: "save_paper_text",
  title: "Save a paper's text",
  description:
    "Saves what you read from a question paper's or syllabus's scanned pages, replacing any earlier text. Write " +
    'Markdown: a "## <year> <exam>" heading for each paper the PDF holds, then the questions numbered as printed ' +
    '("1.", "2. (a)") with their marks. Copy the wording; mark a word you can\'t read as [unclear]. Students never ' +
    "see this text as is.",
  input: z.object({ resourceId: uuid, text: z.string().trim().min(20).max(200_000) }),
  annotations: { idempotentHint: true, destructiveHint: false },
  async run({ resourceId, text }) {
    await requireReadable(resourceId);
    await db
      .insert(paperTexts)
      .values({ resourceId, text, readBy })
      .onConflictDoUpdate({ target: paperTexts.resourceId, set: { text, readBy, updatedAt: new Date() } });
    return { saved: true, resourceId, characters: text.length };
  },
});

const draftQuestion = z.object({
  text: z.string().trim().min(5).max(4000).describe("The question as a student reads it"),
  topic: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe('Syllabus unit or topic, e.g. "Unit 3: Boolean algebra"'),
  marks: z.number().int().min(1).max(100).optional(),
  askedIn: z
    .array(
      z.object({
        resourceId: uuid,
        year: z.number().int().min(1950).max(2200),
        session: z
          .string()
          .trim()
          .min(1)
          .max(40)
          .describe('The sitting as the paper prints it: "Fall", "Spring", "Fall back", "Model question"'),
        label: z.string().trim().min(1).max(40).optional().describe('Its number in that paper, e.g. "3(b)"'),
      }),
    )
    .max(30)
    .default([])
    .describe(
      "Repeated questions: every exam it was asked in, once each (year + session), with the PDF it is printed in. " +
        "Practice questions: leave empty.",
    ),
});

export const saveDraftQuestions = defineTool({
  name: "save_draft_questions",
  title: "Save draft questions",
  description:
    "Replaces this subject's DRAFT questions of one kind with the list given; published questions are never " +
    "changed, and an empty list clears the drafts. repeated: questions asked in past papers, grouped when the " +
    "wording differs but the question is the same; list every exam it was asked in (askedIn: year, session, the PDF " +
    "it is printed in, its number). One PDF can hold several exams, and the same exam can be scanned into two PDFs: " +
    "name each exam once. The page shows only questions asked in 2 or more exams. practice: questions suggested " +
    "from the syllabus for topics the papers don't cover well; askedIn empty. Leave out questions already " +
    "published: they stay as they are, and a copy would show twice. The admin reviews and publishes " +
    "drafts in the admin panel.",
  input: z.object({
    subjectId: uuid,
    kind: z.enum(["repeated", "practice"]),
    questions: z.array(draftQuestion).max(200),
  }),
  annotations: { destructiveHint: true, idempotentHint: true },
  async run({ subjectId, kind, questions }) {
    await requireSubject(subjectId);
    const papers = await db
      .select({ id: resources.id, year: resources.year, yearFrom: resources.yearFrom })
      .from(resources)
      .where(and(eq(resources.subjectId, subjectId), eq(resources.kind, "question_paper")));
    const byId = new Map(papers.map((paper) => [paper.id, paper]));

    questions.forEach((question, index) => {
      const where = `questions.${index}`;
      if (kind === "practice" && question.askedIn.length) {
        throw new ToolError(`${where}: practice questions are not from a paper; leave askedIn empty.`);
      }
      if (kind === "repeated" && !question.askedIn.length) {
        throw new ToolError(`${where}: a repeated question needs askedIn (the papers and years it was asked in).`);
      }
      // One exam once, whichever PDF it is printed in (the same exam can be scanned into two).
      const seen = new Set<string>();
      for (const source of question.askedIn) {
        const paper = byId.get(source.resourceId);
        if (!paper) {
          throw new ToolError(`${where}: ${source.resourceId} is not one of this subject's question papers.`);
        }
        const to = paper.year;
        const from = paper.yearFrom ?? paper.year;
        if (to === null || from === null || source.year < from || source.year > to) {
          const covers = to === null ? "no year" : from === to ? `${to}` : `${from}–${to}`;
          // Don't let the agent relabel the exam to fit: the record is what's wrong, and the admin fixes it.
          throw new ToolError(
            `${where}: paper ${source.resourceId} is recorded as ${covers}, not ${source.year}. If the PDF really ` +
              `holds the ${source.year} exam, its years are wrong on the site: fix them with update_paper (years: ` +
              `the oldest and newest exam it holds), then save again.`,
          );
        }
        const key = `${source.year}:${source.session.toLowerCase()}`;
        if (seen.has(key)) {
          throw new ToolError(
            `${where}: the ${source.year} ${source.session} exam is listed twice; name each exam once.`,
          );
        }
        seen.add(key);
      }
    });

    return db.transaction(async (tx) => {
      // Serialises two saves for the same subject and kind, so neither sees the other's half-written drafts.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`subject-questions:${subjectId}:${kind}`}))`);
      await tx
        .delete(subjectQuestions)
        .where(
          and(
            eq(subjectQuestions.subjectId, subjectId),
            eq(subjectQuestions.kind, kind),
            eq(subjectQuestions.status, "draft"),
          ),
        );
      const [{ last } = { last: null }] = await tx
        .select({ last: max(subjectQuestions.position) })
        .from(subjectQuestions)
        .where(and(eq(subjectQuestions.subjectId, subjectId), eq(subjectQuestions.kind, kind)));
      const start = (last ?? -1) + 1;
      if (questions.length) {
        const inserted = await tx
          .insert(subjectQuestions)
          .values(
            questions.map((question, index) => ({
              subjectId,
              kind,
              text: question.text,
              topic: question.topic ?? null,
              marks: question.marks ?? null,
              position: start + index,
            })),
          )
          .returning({ id: subjectQuestions.id });
        const sources = questions.flatMap((question, index) =>
          question.askedIn.map((source) => ({
            questionId: inserted[index]!.id,
            resourceId: source.resourceId,
            year: source.year,
            session: source.session,
            label: source.label ?? null,
          })),
        );
        if (sources.length) await tx.insert(subjectQuestionSources).values(sources);
      }
      const [{ published }] = await tx
        .select({ published: sql<number>`count(*)::int` })
        .from(subjectQuestions)
        .where(
          and(
            eq(subjectQuestions.subjectId, subjectId),
            eq(subjectQuestions.kind, kind),
            eq(subjectQuestions.status, "published"),
          ),
        );
      return {
        savedDrafts: questions.length,
        publishedKept: published,
        next: "The admin reviews and publishes them in the admin panel (Subjects → this subject → Questions).",
      };
    });
  },
});

export const adminTools: Tool[] = [
  listSubjects,
  getSubject,
  getPaperText,
  savePaperText,
  saveDraftQuestions,
  ...editTools,
  ...catalogTools,
];

export const adminInstructions = `Hernehoraa's admin tools: the site's past papers (scanned PDFs) and the questions worked out from them.
To make a subject's questions:
1. list_subjects to find it, then get_subject for its papers, syllabus and current questions.
2. For each paper without saved text, download its files, read every page, and save_paper_text. Use get_paper_text for papers already read.
3. Group the questions asked in more than one exam and save_draft_questions with kind "repeated", listing every exam (year + session, once each) in askedIn. A PDF can hold several exams; read each exam's year and session from its own header, not from the PDF's title.
   Count only exams of the current course. An exam may be of an old course (its header says "(Old)", or a PDF prints the same sitting twice, "(New)" and "(Old)"): save its text, but before leaving it out, compare its questions with the syllabus. Leave it out only if they don't fit the current syllabus; if they do, count it. An exam whose header names no course counts unless its questions don't fit the syllabus either. In your reply, list each exam you left out and why.
4. From the syllabus, suggest practice questions for topics the papers cover little, and save them with kind "practice".
5. Fix what you find wrong on the site while reading, with update_paper and update_subject: a PDF's years (it holds more exams than it is recorded for), a vague title, the course code the syllabus prints, a subject's address (slug) that names another subject. Give a reason; each edit is live at once and logged for the admin. Don't change things for taste. A paper that only repeats another's exams can be hidden with hide_paper, after citing those exams from the other PDF.
To grow the catalog (new universities, programs, subjects, class streams): list_catalog first, then create_university, create_program, add_subjects and create_stream. Add only what an official source shows (the university's, its faculty's or exam office's, NEB's or CDC's own site, never a student or coaching site), in its current curriculum, with names and codes as printed; give that page or PDF as the source. Leave out what you can't confirm, and say so in your reply. Electives go in only when the structure places them in a term. An official past paper or syllabus PDF goes on its subject with add_paper; it is published at once.
Questions you save are drafts for the admin to review; saving again replaces the drafts, so leave out questions already published (get_subject lists them). Publish with publish_questions only when the admin asks you to. Don't invent years or papers; only cite papers get_subject lists. Report what you can't fix (a paper scanned twice, a missing page) in your reply to the admin.`;

import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The review screen's writes, through the shared helpers: each only ever
 * touches the subject it is given.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasDb)("subject questions (database)", () => {
  let cleanup = async () => {};
  const ids = { subject: "", other: "", paper: "", repeated: "", practice: "", foreign: "" };

  async function load() {
    const { db } = await import("@/lib/db");
    const schema = await import("@/lib/db/schema");
    const questions = await import("./questions");
    const { eq, inArray } = await import("drizzle-orm");
    return { db, schema, questions, eq, inArray };
  }

  beforeAll(async () => {
    const { db, schema, eq, inArray } = await load();
    const [university] = await db
      .insert(schema.universities)
      .values({ slug: `questions-${suffix}`, name: `Questions University ${suffix}` })
      .returning();
    const [program] = await db
      .insert(schema.programs)
      .values({
        universityId: university!.id,
        slug: "bca",
        name: "BCA",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning();
    const [subject, other] = await db
      .insert(schema.subjects)
      .values([
        { programId: program!.id, term: 1, slug: "logic", name: "Logic" },
        { programId: program!.id, term: 1, slug: "other", name: "Other" },
      ])
      .returning();
    ids.subject = subject!.id;
    ids.other = other!.id;
    const [paper] = await db
      .insert(schema.resources)
      .values({ subjectId: ids.subject, kind: "question_paper", slug: "papers", title: "2023–2025", year: 2025 })
      .returning();
    ids.paper = paper!.id;
    const [repeated, practice, foreign] = await db
      .insert(schema.subjectQuestions)
      .values([
        { subjectId: ids.subject, kind: "repeated", text: "Explain a flip-flop.", marks: 8, position: 0 },
        { subjectId: ids.subject, kind: "practice", text: "Design a counter.", position: 0 },
        { subjectId: ids.other, kind: "practice", text: "Another subject's question.", position: 0 },
      ])
      .returning();
    ids.repeated = repeated!.id;
    ids.practice = practice!.id;
    ids.foreign = foreign!.id;
    // Inserted out of order: listed by year, Spring before Fall, and an old-course sitting after its twin.
    await db.insert(schema.subjectQuestionSources).values(
      (
        [
          [2025, "Fall"],
          [2024, "Fall (Old)"],
          [2024, "Fall"],
          [2024, "Spring"],
        ] as const
      ).map(([year, session]) => ({ questionId: ids.repeated, resourceId: ids.paper, year, session, label: "1(a)" })),
    );

    cleanup = async () => {
      await db
        .delete(schema.subjectQuestions)
        .where(inArray(schema.subjectQuestions.subjectId, [ids.subject, ids.other]));
      await db.delete(schema.resources).where(eq(schema.resources.id, ids.paper));
      await db.delete(schema.subjects).where(inArray(schema.subjects.id, [ids.subject, ids.other]));
      await db.delete(schema.programs).where(eq(schema.programs.id, program!.id));
      await db.delete(schema.universities).where(eq(schema.universities.id, university!.id));
    };
  });

  afterAll(() => cleanup());

  test("lists a subject's questions with their exams in order, and nothing of another subject", async () => {
    const { questions } = await load();
    const rows = await questions.listSubjectQuestionsForAdmin(ids.subject);
    expect(rows.map((row) => row.id).sort()).toEqual([ids.repeated, ids.practice].sort());
    const repeated = rows.find((row) => row.id === ids.repeated)!;
    expect(repeated.sources.map((source) => `${source.year} ${source.session}`)).toEqual([
      "2024 Spring",
      "2024 Fall",
      "2024 Fall (Old)",
      "2025 Fall",
    ]);
    expect(repeated.sources[0]).toMatchObject({ paperTitle: "2023–2025", label: "1(a)" });
  });

  test("publishes and unpublishes many at once, skipping another subject's ids", async () => {
    const { db, schema, questions, inArray } = await load();
    const all = [ids.repeated, ids.practice, ids.foreign];
    expect(await questions.setQuestionStatus({ subjectId: ids.subject, ids: all, status: "published" })).toBe(2);
    // Already published: nothing changes the second time.
    expect(await questions.setQuestionStatus({ subjectId: ids.subject, ids: all, status: "published" })).toBe(0);
    const rows = await db
      .select({ id: schema.subjectQuestions.id, status: schema.subjectQuestions.status })
      .from(schema.subjectQuestions)
      .where(inArray(schema.subjectQuestions.id, all));
    expect(Object.fromEntries(rows.map((row) => [row.id, row.status]))).toEqual({
      [ids.repeated]: "published",
      [ids.practice]: "published",
      [ids.foreign]: "draft",
    });
    expect(await questions.setQuestionStatus({ subjectId: ids.subject, ids: [ids.practice], status: "draft" })).toBe(1);
  });

  test("edits one question's wording, topic and marks; refuses another subject's", async () => {
    const { db, schema, questions, eq } = await load();
    const fields = questions.questionFields.parse({ text: "  Explain a JK flip-flop.  ", topic: "  ", marks: null });
    expect(fields).toEqual({ text: "Explain a JK flip-flop.", topic: null, marks: null });
    expect(await questions.updateQuestion({ subjectId: ids.subject, id: ids.repeated, ...fields })).toBe(true);
    expect(await questions.updateQuestion({ subjectId: ids.subject, id: ids.foreign, ...fields })).toBe(false);
    const [row] = await db
      .select({ text: schema.subjectQuestions.text, marks: schema.subjectQuestions.marks })
      .from(schema.subjectQuestions)
      .where(eq(schema.subjectQuestions.id, ids.repeated));
    expect(row).toEqual({ text: "Explain a JK flip-flop.", marks: null });
    expect(questions.questionFields.safeParse({ text: "Hi", topic: null, marks: 101 }).success).toBe(false);
  });

  test("deletes only this subject's questions, with where they were asked", async () => {
    const { db, schema, questions, eq } = await load();
    expect(await questions.deleteQuestions({ subjectId: ids.subject, ids: [ids.repeated, ids.foreign] })).toBe(1);
    const sources = await db
      .select()
      .from(schema.subjectQuestionSources)
      .where(eq(schema.subjectQuestionSources.questionId, ids.repeated));
    expect(sources).toEqual([]);
    const [foreign] = await db
      .select({ id: schema.subjectQuestions.id })
      .from(schema.subjectQuestions)
      .where(eq(schema.subjectQuestions.id, ids.foreign));
    expect(foreign?.id).toBe(ids.foreign);
  });
});

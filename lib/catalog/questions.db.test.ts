import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasDb)("published questions for a subject's page (database)", () => {
  let cleanup = async () => {};
  let subjectId = "";

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const schema = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const [university] = await db
      .insert(schema.universities)
      .values({ slug: `public-q-${suffix}`, name: `Public Q ${suffix}` })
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
    const [subject] = await db
      .insert(schema.subjects)
      .values({ programId: program!.id, term: 1, slug: "logic", name: "Logic" })
      .returning();
    subjectId = subject!.id;
    const paper = (slug: string, status: "draft" | "published") =>
      db
        .insert(schema.resources)
        .values({
          subjectId,
          kind: "question_paper",
          slug,
          title: slug,
          year: 2025,
          yearFrom: 2023,
          status,
          publishedAt: status === "published" ? new Date() : null,
        })
        .returning()
        .then(([row]) => row!);
    const live = await paper("live", "published");
    const hidden = await paper("hidden", "draft");
    const question = (text: string, kind: "repeated" | "practice", status: "draft" | "published", position: number) =>
      db
        .insert(schema.subjectQuestions)
        .values({
          subjectId,
          kind,
          text,
          status,
          position,
          publishedAt: status === "published" ? new Date() : null,
        })
        .returning()
        .then(([row]) => row!);
    const twice = await question("Asked twice", "repeated", "published", 0);
    const thrice = await question("Asked three times", "repeated", "published", 1);
    const once = await question("Asked once", "repeated", "published", 2);
    // Twice in all, but one of those sittings is only in a paper students can't open.
    const halfHidden = await question("Asked twice, once in a hidden paper", "repeated", "published", 3);
    const draft = await question("A draft asked twice", "repeated", "draft", 4);
    await question("Practise this", "practice", "published", 0);
    await question("A practice draft", "practice", "draft", 1);
    const source = (questionId: string, year: number, session: string, resourceId = live.id) => ({
      questionId,
      year,
      session,
      resourceId,
      label: "1(a)",
    });
    await db
      .insert(schema.subjectQuestionSources)
      .values([
        source(twice.id, 2025, "Fall"),
        source(twice.id, 2023, "Fall"),
        source(thrice.id, 2024, "Spring"),
        source(thrice.id, 2024, "Fall (Old)"),
        source(thrice.id, 2024, "Fall"),
        source(once.id, 2024, "Fall"),
        source(halfHidden.id, 2024, "Fall"),
        source(halfHidden.id, 2025, "Fall", hidden.id),
        source(draft.id, 2023, "Fall"),
        source(draft.id, 2024, "Fall"),
      ]);

    cleanup = async () => {
      await db.delete(schema.subjectQuestions).where(eq(schema.subjectQuestions.subjectId, subjectId));
      await db.delete(schema.resources).where(eq(schema.resources.subjectId, subjectId));
      await db.delete(schema.subjects).where(eq(schema.subjects.id, subjectId));
      await db.delete(schema.programs).where(eq(schema.programs.id, program!.id));
      await db.delete(schema.universities).where(eq(schema.universities.id, university!.id));
    };
  });

  afterAll(() => cleanup());

  test("repeated: published, asked in 2+ exams of published papers, most asked first, exams in order", async () => {
    const { publishedQuestionsOf } = await import("./questions");
    const { repeated, practice } = await publishedQuestionsOf(subjectId);
    expect(repeated.map((question) => question.text)).toEqual(["Asked three times", "Asked twice"]);
    expect(repeated[0]!.exams.map((exam) => `${exam.year} ${exam.session}`)).toEqual([
      "2024 Spring",
      "2024 Fall",
      "2024 Fall (Old)",
    ]);
    expect(repeated[1]!.exams.map((exam) => exam.year)).toEqual([2023, 2025]);
    expect(repeated[0]!.exams[0]).toMatchObject({ resourceSlug: "live", label: "1(a)" });
    expect(practice.map((question) => question.text)).toEqual(["Practise this"]);
  });
});

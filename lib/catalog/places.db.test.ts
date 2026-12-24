import { afterAll, describe, expect, mock, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The rows carry a random suffix and are deleted at the end.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

// The catalog queries are cached Next functions; outside Next they just run.
const nextCache = await import("next/cache");
mock.module("next/cache", () => ({ ...nextCache, cacheLife() {}, cacheTag() {} }));

describe.skipIf(!hasDb)("places with papers first (database)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const ids = { universities: [] as string[], program: "", subject: "" };

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { eq, inArray } = await import("drizzle-orm");
    if (ids.program) {
      const programSubjects = db.select({ id: subjects.id }).from(subjects).where(eq(subjects.programId, ids.program));
      await db.delete(resources).where(inArray(resources.subjectId, programSubjects));
      await db.delete(subjects).where(eq(subjects.programId, ids.program));
    }
    if (ids.program) await db.delete(programs).where(eq(programs.id, ids.program));
    if (ids.universities.length) await db.delete(universities).where(inArray(universities.id, ids.universities));
  });

  test("a university with published papers comes before an empty one, whatever their names", async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { listUniversities, listUniversityPage } = await import("./queries");

    // "Aaa…" sorts first by name but has nothing; "Zzz…" has one published paper and one draft.
    const [empty, full] = await db
      .insert(universities)
      .values([
        { slug: `aaa-${suffix}`, name: `Aaa Empty ${suffix}` },
        { slug: `zzz-${suffix}`, name: `Zzz Full ${suffix}` },
      ])
      .returning({ id: universities.id });
    ids.universities.push(empty!.id, full!.id);
    const [program] = await db
      .insert(programs)
      .values({
        universityId: full!.id,
        slug: "bca",
        name: "BCA",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning({ id: programs.id });
    ids.program = program!.id;
    const [subject] = await db
      .insert(subjects)
      .values({ programId: program!.id, term: 1, slug: "maths", name: "Maths" })
      .returning({ id: subjects.id });
    ids.subject = subject!.id;
    await db.insert(resources).values([
      {
        subjectId: subject!.id,
        kind: "question_paper",
        slug: "2024",
        title: "2024",
        year: 2024,
        status: "published",
        publishedAt: new Date(),
      },
      { subjectId: subject!.id, kind: "question_paper", slug: "2025", title: "2025", year: 2025, status: "draft" },
    ]);

    const all = await listUniversities();
    const mine = all.filter((row) => ids.universities.includes(row.id));
    expect(mine.map((row) => [row.name, row.items])).toEqual([
      [`Zzz Full ${suffix}`, 1],
      [`Aaa Empty ${suffix}`, 0],
    ]);
    // Every university with papers is listed before every empty one.
    const firstEmpty = all.findIndex((row) => row.items === 0);
    expect(firstEmpty === -1 || all.slice(firstEmpty).every((row) => row.items === 0)).toBe(true);

    const page = await listUniversityPage({ q: suffix, program: "", page: 1 });
    expect(page.rows.map((row) => [row.name, row.items])).toEqual([
      [`Zzz Full ${suffix}`, 1],
      [`Aaa Empty ${suffix}`, 0],
    ]);
  });

  test("classes with papers come before empty ones", async () => {
    const { listSchoolClasses } = await import("./queries");
    const classes = await listSchoolClasses();
    const firstEmpty = classes.findIndex((row) => row.items === 0);
    expect(firstEmpty === -1 || classes.slice(firstEmpty).every((row) => row.items === 0)).toBe(true);
  });

  test("a semester's subjects: newest paper by exam year, syllabus, and only the questions its tab shows", async () => {
    const { db } = await import("@/lib/db");
    const { resources, subjectQuestions, subjectQuestionSources, subjects } = await import("@/lib/db/schema");
    const { listSemesterSubjects } = await import("./queries");

    const [subject] = await db
      .insert(subjects)
      .values({ programId: ids.program, term: 2, slug: "physics", name: "Physics" })
      .returning({ id: subjects.id });
    const published = { status: "published" as const, publishedAt: new Date() };
    const [, paper2025] = await db
      .insert(resources)
      .values([
        { subjectId: subject!.id, kind: "question_paper", slug: "2023", title: "2023", year: 2023, ...published },
        { subjectId: subject!.id, kind: "question_paper", slug: "2025", title: "2025", year: 2025, ...published },
        { subjectId: subject!.id, kind: "question_paper", slug: "2026", title: "2026", year: 2026, status: "draft" },
        { subjectId: subject!.id, kind: "syllabus", slug: "syllabus", title: "Syllabus", ...published },
      ])
      .returning({ id: resources.id });
    const [twice, once] = await db
      .insert(subjectQuestions)
      .values([
        { subjectId: subject!.id, kind: "repeated", text: "Asked twice", ...published },
        { subjectId: subject!.id, kind: "repeated", text: "Asked once", ...published },
        { subjectId: subject!.id, kind: "practice", text: "Practice", ...published },
        { subjectId: subject!.id, kind: "practice", text: "A draft" },
      ])
      .returning({ id: subjectQuestions.id });
    await db.insert(subjectQuestionSources).values([
      { questionId: twice!.id, resourceId: paper2025!.id, year: 2025, session: "Fall" },
      { questionId: twice!.id, resourceId: paper2025!.id, year: 2024, session: "Spring" },
      { questionId: once!.id, resourceId: paper2025!.id, year: 2025, session: "Fall" },
    ]);

    const rows = await listSemesterSubjects({ programId: ids.program, term: 2 });
    expect(rows).toEqual([
      {
        slug: "physics",
        name: "Physics",
        code: null,
        paperCount: 2,
        noteCount: 0,
        newestPaper: { slug: "2025", title: "2025" },
        syllabus: "syllabus",
        // "Asked twice" and the published practice question: one exam isn't "repeated".
        questionCount: 2,
      },
    ]);
    // Questions and resources go with the subject's cleanup in afterAll.
  });
});

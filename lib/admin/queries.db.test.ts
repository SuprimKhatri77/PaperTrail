import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasDb)("admin queries (database)", () => {
  let cleanup = async () => {};
  let universityId = "";
  let programId = "";
  let classId = "";
  let subjectIds = { b: "", a: "", classSubject: "" };

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, schoolClasses, subjects, universities } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");

    const [university] = await db
      .insert(universities)
      .values({ slug: `test-uni-${suffix}`, name: `Test University ${suffix}` })
      .returning();
    const [program] = await db
      .insert(programs)
      .values({
        universityId: university.id,
        slug: "test-program",
        name: "Test Program",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning();
    // Inserted out of order to check the term, then name ordering.
    const [subjectB, subjectA] = await db
      .insert(subjects)
      .values([
        { programId: program.id, term: 2, slug: "b", name: "B" },
        { programId: program.id, term: 1, slug: "a", name: "A" },
      ])
      .returning();
    // Grade is unique, so take one that is free in the local database.
    const taken = new Set(
      (await db.select({ grade: schoolClasses.grade }).from(schoolClasses)).map((row) => row.grade),
    );
    const grade = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].find((value) => !taken.has(value));
    if (!grade) throw new Error("No free school class grade for the test");
    const [schoolClass] = await db
      .insert(schoolClasses)
      .values({ slug: `test-class-${suffix}`, name: `Test Class ${suffix}`, grade })
      .returning();
    const [classSubject] = await db
      .insert(subjects)
      .values({ classId: schoolClass.id, slug: "science", name: "Science" })
      .returning();
    const [resource] = await db
      .insert(resources)
      .values({ subjectId: subjectA.id, kind: "note", slug: "notes", title: "Notes" })
      .returning();
    universityId = university.id;
    programId = program.id;
    classId = schoolClass.id;
    subjectIds = { a: subjectA.id, b: subjectB.id, classSubject: classSubject.id };

    cleanup = async () => {
      await db.delete(resources).where(eq(resources.id, resource.id));
      await db.delete(subjects).where(eq(subjects.programId, program.id));
      await db.delete(subjects).where(eq(subjects.classId, schoolClass.id));
      await db.delete(schoolClasses).where(eq(schoolClasses.id, schoolClass.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
    };
  });

  afterAll(() => cleanup());

  // Regression: hand-written count subqueries lost their table qualifiers in
  // single-table selects and always returned 0.
  test("counts programs per university and subjects per program", async () => {
    const { getUniversityForAdmin, listUniversitiesForAdmin } = await import("./queries");

    const list = await listUniversitiesForAdmin({ q: suffix });
    expect(list.total).toBe(1);
    expect(list.rows[0]).toMatchObject({ id: universityId, programCount: 1 });

    const detail = await getUniversityForAdmin(universityId);
    expect(detail?.programs).toHaveLength(1);
    expect(detail?.programs[0].subjectCount).toBe(2);
  });

  test("lists a program's subjects by term with resource counts", async () => {
    const { getProgramForAdmin } = await import("./queries");

    const program = await getProgramForAdmin(programId);
    expect(program?.university.id).toBe(universityId);
    expect(program?.subjects.map((subject) => [subject.term, subject.name, subject.resourceCount])).toEqual([
      [1, "A", 1],
      [2, "B", 0],
    ]);
  });

  test("counts subjects per school class", async () => {
    const { getSchoolClassForAdmin, listSchoolClassesForAdmin } = await import("./queries");

    const list = await listSchoolClassesForAdmin({ q: suffix });
    expect(list.rows.find((row) => row.id === classId)?.subjectCount).toBe(1);

    const detail = await getSchoolClassForAdmin(classId);
    expect(detail?.subjects.map((subject) => subject.id)).toEqual([subjectIds.classSubject]);
  });

  test("returns the parent context of a subject", async () => {
    const { getSubjectForAdmin } = await import("./queries");

    const inProgram = await getSubjectForAdmin(subjectIds.b);
    expect(inProgram?.parent).toMatchObject({
      kind: "program",
      program: { id: programId, termCount: 8 },
      university: { id: universityId },
    });

    const inClass = await getSubjectForAdmin(subjectIds.classSubject);
    expect(inClass?.parent).toMatchObject({ kind: "class", schoolClass: { id: classId } });
  });

  test("pages programs and subjects with search and filters", async () => {
    const { listProgramsForAdmin, listSubjectsForAdmin, findSubjectsForPicker } = await import("./queries");

    const programList = await listProgramsForAdmin({ universityId });
    expect(programList.rows.map((row) => [row.name, row.subjectCount])).toEqual([["Test Program", 2]]);

    // Words match the subject and its place: the university's suffix plus the subject name.
    const bySearch = await listSubjectsForAdmin({ q: `${suffix} a` });
    expect(bySearch.rows.map((row) => row.id)).toContain(subjectIds.a);

    const inProgram = await listSubjectsForAdmin({ programId });
    expect(inProgram.total).toBe(2);
    expect(inProgram.rows.map((row) => row.name)).toEqual(["A", "B"]);

    const empty = await listSubjectsForAdmin({ programId, empty: true });
    expect(empty.rows.map((row) => row.id)).toEqual([subjectIds.b]);

    const school = await listSubjectsForAdmin({ classId });
    expect(school.rows.map((row) => row.id)).toEqual([subjectIds.classSubject]);

    const picked = await findSubjectsForPicker({ id: subjectIds.a });
    expect(picked[0]).toMatchObject({ name: "A", program: { id: programId } });
  });

  test("finds filter options a page at a time, searched on the server", async () => {
    const { findFilterOptions, getFilterOptionLabel } = await import("./queries");
    const { FILTER_PAGE_SIZE } = await import("@/lib/list-params");

    // The university's suffix finds its program (program and university words both match).
    const programs = await findFilterOptions("programs", { q: suffix });
    expect(programs.options).toEqual([
      { value: programId, label: "Test Program", detail: `Test University ${suffix}` },
    ]);
    expect(programs.nextPage).toBeNull();

    const universities = await findFilterOptions("universities", { q: `university ${suffix}` });
    expect(universities.options.map((option) => option.value)).toEqual([universityId]);

    const classes = await findFilterOptions("classes", { q: suffix });
    expect(classes.options[0]).toMatchObject({ value: classId, label: `Test Class ${suffix}` });

    // Pages never overlap, and only a full page says another may follow.
    const first = await findFilterOptions("programs", { page: 1 });
    expect(first.options.length).toBeLessThanOrEqual(FILTER_PAGE_SIZE);
    if (first.nextPage) {
      const second = await findFilterOptions("programs", { page: first.nextPage });
      const seen = new Set(first.options.map((option) => option.value));
      expect(second.options.some((option) => seen.has(option.value))).toBe(false);
    }

    expect(await getFilterOptionLabel("programs", programId)).toBe(`Test Program · Test University ${suffix}`);
    expect(await getFilterOptionLabel("classes", classId)).toBe(`Test Class ${suffix}`);
    expect(await getFilterOptionLabel("universities", null)).toBeNull();
  });
});

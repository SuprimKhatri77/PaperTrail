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

describe.skipIf(!hasDb)("subject addresses (database)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const ids = { university: "", program: "", schoolClass: "" };

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, schoolClasses, subjects, universities } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    // Their redirects go with them (on delete cascade).
    if (ids.program) await db.delete(subjects).where(eq(subjects.programId, ids.program));
    if (ids.program) await db.delete(programs).where(eq(programs.id, ids.program));
    if (ids.university) await db.delete(universities).where(eq(universities.id, ids.university));
    if (ids.schoolClass) await db.delete(subjects).where(eq(subjects.classId, ids.schoolClass));
    if (ids.schoolClass) await db.delete(schoolClasses).where(eq(schoolClasses.id, ids.schoolClass));
  });

  test("a program subject's old address redirects to its new one, until another subject takes it", async () => {
    const { db } = await import("@/lib/db");
    const { programs, subjects, universities } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const { claimSubjectAddress, recordSubjectAddressChange } = await import("./subject-address");
    const { findMovedSubject } = await import("@/lib/catalog/queries");

    const [university] = await db
      .insert(universities)
      .values({ slug: `subj-${suffix}`, name: `Subject address test ${suffix}` })
      .returning({ id: universities.id });
    ids.university = university.id;
    const [program] = await db
      .insert(programs)
      .values({
        universityId: university.id,
        slug: "bca",
        name: "BCA",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning({ id: programs.id });
    ids.program = program.id;
    const parent = { programId: program.id, classId: null };
    const [subject] = await db
      .insert(subjects)
      .values({ programId: program.id, term: 1, slug: "maths-network", name: "Maths" })
      .returning({ id: subjects.id });
    const base = `/u/subj-${suffix}/bca`;
    const oldPath = {
      kind: "program",
      university: `subj-${suffix}`,
      program: "bca",
      term: "semester-1",
      subject: "maths-network",
    } as const;

    // Nothing moved yet, and a live subject is never "moved".
    expect(await findMovedSubject(oldPath)).toBeNull();

    // The admin fixes the slug.
    await db.update(subjects).set({ slug: "maths" }).where(eq(subjects.id, subject.id));
    await recordSubjectAddressChange(
      db,
      subject.id,
      parent,
      { slug: "maths-network", term: 1 },
      { slug: "maths", term: 1 },
    );
    expect(String(await findMovedSubject(oldPath))).toBe(`${base}/semester-1/maths`);
    // The new address is live, so nothing redirects from it.
    expect(await findMovedSubject({ ...oldPath, subject: "maths" })).toBeNull();
    // A term the program doesn't have, or a year in a semester program, is still a 404.
    expect(await findMovedSubject({ ...oldPath, term: "semester-9" })).toBeNull();
    expect(await findMovedSubject({ ...oldPath, term: "year-1" })).toBeNull();

    // Then moves it to semester 2: the old term's URL follows it, under either slug.
    await db.update(subjects).set({ term: 2 }).where(eq(subjects.id, subject.id));
    await recordSubjectAddressChange(db, subject.id, parent, { slug: "maths", term: 1 }, { slug: "maths", term: 2 });
    expect(String(await findMovedSubject(oldPath))).toBe(`${base}/semester-2/maths`);
    expect(String(await findMovedSubject({ ...oldPath, subject: "maths" }))).toBe(`${base}/semester-2/maths`);

    // Saving without a change records nothing new.
    await recordSubjectAddressChange(db, subject.id, parent, { slug: "maths", term: 2 }, { slug: "maths", term: 2 });
    expect(await findMovedSubject({ ...oldPath, term: "semester-2", subject: "maths" })).toBeNull();

    // A new subject at the old slug takes it over, in any term of the program.
    await db
      .insert(subjects)
      .values({ programId: program.id, term: 3, slug: "maths-network", name: "Maths and networks" });
    await claimSubjectAddress(db, parent, "maths-network");
    expect(await findMovedSubject(oldPath)).toBeNull();
    expect(await findMovedSubject({ ...oldPath, term: "semester-3" })).toBeNull();
  });

  test("a class subject's old address redirects within its class", async () => {
    const { db } = await import("@/lib/db");
    const { schoolClasses, subjects } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const { recordSubjectAddressChange } = await import("./subject-address");
    const { findMovedSubject } = await import("@/lib/catalog/queries");

    // Grades are unique: pick one no class uses yet.
    const used = new Set((await db.select({ grade: schoolClasses.grade }).from(schoolClasses)).map((row) => row.grade));
    const grade = [...Array(12).keys()].map((n) => n + 1).find((n) => !used.has(n));
    if (!grade) return; // Every grade has a class in this database: nothing to test with.
    const [schoolClass] = await db
      .insert(schoolClasses)
      .values({ slug: `class-${suffix}`, name: `Class ${suffix}`, grade })
      .returning({ id: schoolClasses.id });
    ids.schoolClass = schoolClass.id;
    const [subject] = await db
      .insert(subjects)
      .values({ classId: schoolClass.id, slug: "nepli", name: "Nepali" })
      .returning({ id: subjects.id });
    await db.update(subjects).set({ slug: "nepali" }).where(eq(subjects.id, subject.id));
    await recordSubjectAddressChange(
      db,
      subject.id,
      { programId: null, classId: schoolClass.id },
      { slug: "nepli", term: null },
      { slug: "nepali", term: null },
    );
    const path = { kind: "class", schoolClass: `class-${suffix}`, subject: "nepli" } as const;
    expect(String(await findMovedSubject(path))).toBe(`/class/class-${suffix}/nepali`);
    expect(await findMovedSubject({ ...path, schoolClass: "some-other-class" })).toBeNull();
  });
});

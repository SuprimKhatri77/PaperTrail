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

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, subjects, universities } = await import("@/lib/db/schema");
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
    await db.insert(subjects).values([
      { programId: program.id, term: 1, slug: "a", name: "A" },
      { programId: program.id, term: 2, slug: "b", name: "B" },
    ]);
    universityId = university.id;

    cleanup = async () => {
      await db.delete(subjects).where(eq(subjects.programId, program.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
    };
  });

  afterAll(() => cleanup());

  // Regression: hand-written count subqueries lost their table qualifiers in
  // single-table selects and always returned 0.
  test("counts programs per university and subjects per program", async () => {
    const { getUniversityForAdmin, listUniversitiesForAdmin } = await import("./queries");

    const list = await listUniversitiesForAdmin();
    expect(list.find((row) => row.id === universityId)?.programCount).toBe(1);

    const detail = await getUniversityForAdmin(universityId);
    expect(detail?.programs).toHaveLength(1);
    expect(detail?.programs[0].subjectCount).toBe(2);
  });
});

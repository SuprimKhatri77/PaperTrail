import { describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * Everything happens in a transaction that is rolled back.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

class Rollback extends Error {}

describe.skipIf(!hasDb)("a paper's year range (database)", () => {
  test("a 2022–2024 PDF is from each of those years; only papers take a range, first year before the last", async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { and, asc, eq, sql } = await import("drizzle-orm");
    const { coversYear, everyYear } = await import("./queries");
    const suffix = crypto.randomUUID().slice(0, 8);

    const run = db.transaction(async (tx) => {
      const [university] = await tx
        .insert(universities)
        .values({ slug: `years-${suffix}`, name: `Years test ${suffix}` })
        .returning({ id: universities.id });
      const [program] = await tx
        .insert(programs)
        .values({
          universityId: university.id,
          slug: "p",
          name: "P",
          level: "bachelor",
          termSystem: "semester",
          termCount: 8,
        })
        .returning({ id: programs.id });
      const [subject] = await tx
        .insert(subjects)
        .values({ programId: program.id, term: 1, slug: "s", name: `Years ${suffix}` })
        .returning({ id: subjects.id });
      const paper = (slug: string, year: number, yearFrom: number | null = null) => ({
        subjectId: subject.id,
        kind: "question_paper" as const,
        slug,
        title: slug,
        year,
        yearFrom,
      });
      await tx.insert(resources).values([paper("range", 2024, 2022), paper("y2021", 2021), paper("y2023", 2023)]);

      const mine = eq(resources.subjectId, subject.id);
      const from = async (year: number) =>
        (
          await tx
            .select({ slug: resources.slug })
            .from(resources)
            .where(and(mine, coversYear(year)))
            .orderBy(asc(resources.slug))
        ).map((row) => row.slug);
      expect(await from(2022)).toEqual(["range"]);
      expect(await from(2023)).toEqual(["range", "y2023"]);
      expect(await from(2024)).toEqual(["range"]);
      expect(await from(2021)).toEqual(["y2021"]);
      expect(await from(2025)).toEqual([]);

      const years = await tx
        .selectDistinct({ year: everyYear() })
        .from(resources)
        .where(mine)
        .orderBy(sql`1`);
      expect(years.map((row) => row.year)).toEqual([2021, 2022, 2023, 2024]);

      // The database refuses what the forms would: a range ending before it
      // starts (or on its own year), one before 1950, and a range on a note.
      for (const bad of [
        paper("same", 2024, 2024),
        paper("backwards", 2022, 2024),
        paper("old", 2024, 1900),
        { ...paper("note", 2024, 2022), kind: "note" as const },
      ]) {
        const refused = await tx
          .transaction(async (inner) => {
            await inner.insert(resources).values(bad);
            return false;
          })
          .catch((error: { cause?: { constraint_name?: string } }) => error.cause?.constraint_name ?? true);
        expect(refused).toBe("resources_year_from_valid");
      }
      throw new Rollback();
    });
    await expect(run).rejects.toBeInstanceOf(Rollback);
  });
});

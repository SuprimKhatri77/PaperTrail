import { describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * Everything happens in a transaction that is rolled back.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

class Rollback extends Error {}

describe.skipIf(!hasDb)("explorer search (database)", () => {
  test("every word must match the title, exam label, subject name or code", async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { and, asc, inArray } = await import("drizzle-orm");
    const { resourcesMatching, searchWords } = await import("./queries");
    const suffix = crypto.randomUUID().slice(0, 8);

    const run = db.transaction(async (tx) => {
      const [university] = await tx
        .insert(universities)
        .values({ slug: `search-${suffix}`, name: `Search test ${suffix}` })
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
      const [networks] = await tx
        .insert(subjects)
        .values({
          programId: program.id,
          term: 1,
          slug: "networks",
          name: `Computer Networks ${suffix}`,
          code: "CMP 231",
        })
        .returning({ id: subjects.id });
      const [math] = await tx
        .insert(subjects)
        .values({ programId: program.id, term: 1, slug: "math", name: `Discrete Math ${suffix}`, code: "MTH 112" })
        .returning({ id: subjects.id });
      const paper = (subjectId: string, slug: string, title: string, examLabel: string | null) => ({
        subjectId,
        kind: "question_paper" as const,
        slug,
        title,
        examLabel,
        year: 2023,
        status: "published" as const,
        publishedAt: new Date(),
      });
      await tx
        .insert(resources)
        .values([
          paper(networks.id, "a", "Fall regular 2023", null),
          paper(networks.id, "b", "Board exam 2023", "Spring back"),
          paper(math.id, "c", "Fall regular 2023", "100% model"),
        ]);

      // Only this test's rows: everything else in the database is someone else's.
      const mine = [networks.id, math.id];
      async function search(q: string) {
        const rows = await tx
          .select({ slug: resources.slug })
          .from(resources)
          .where(
            and(
              inArray(resources.subjectId, mine),
              ...searchWords(q).map((word) => inArray(resources.id, resourcesMatching(word))),
            ),
          )
          .orderBy(asc(resources.slug));
        return rows.map((row) => row.slug);
      }

      // One word from the subject, one from the title.
      expect(await search(`network ${"FALL"}`)).toEqual(["a"]);
      expect(await search("cmp 231 spring")).toEqual(["b"]);
      expect(await search("fall regular")).toEqual(["a", "c"]);
      expect(await search(`${suffix} 2023`)).toEqual(["a", "b", "c"]);
      expect(await search("network math")).toEqual([]);
      // Pattern characters are plain text.
      expect(await search("100%")).toEqual(["c"]);
      expect(await search("%")).toEqual(["c"]);
      expect(await search("_")).toEqual([]);
      throw new Rollback();
    });
    await expect(run).rejects.toBeInstanceOf(Rollback);
  });
});

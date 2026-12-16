import { describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * Everything happens in a transaction that is rolled back.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

class Rollback extends Error {}

describe.skipIf(!hasDb)("resource order (database)", () => {
  test("new papers and notes slot in by year and unit, and a saved order sticks", async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { and, eq } = await import("drizzle-orm");
    const { joiningPosition, resourceOrder, writeResourceOrder, defaultOrderIds } = await import("./resource-order");
    const suffix = crypto.randomUUID().slice(0, 8);

    const run = db.transaction(async (tx) => {
      const [university] = await tx
        .insert(universities)
        .values({ slug: `order-${suffix}`, name: `Order test ${suffix}` })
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
        .values({ programId: program.id, term: 1, slug: "s", name: "S" })
        .returning({ id: subjects.id });

      async function add(
        kind: "question_paper" | "note",
        title: string,
        year: number | null,
        unitNumber: number | null = null,
      ) {
        const [row] = await tx
          .insert(resources)
          .values({
            subjectId: subject.id,
            kind,
            slug: title.toLowerCase().replaceAll(" ", "-"),
            title,
            year,
            unitNumber,
            position: await joiningPosition(tx, subject.id, kind, { unitNumber, year, title }),
          })
          .returning({ id: resources.id });
        return row.id;
      }
      async function titles(kind: "question_paper" | "note") {
        const rows = await tx
          .select({ title: resources.title })
          .from(resources)
          .where(and(eq(resources.subjectId, subject.id), eq(resources.kind, kind)))
          .orderBy(...resourceOrder);
        return rows.map((row) => row.title);
      }

      // Papers: each new one goes to its year's place, newest first.
      const p2022 = await add("question_paper", "Paper 2022", 2022);
      const p2024 = await add("question_paper", "Paper 2024", 2024);
      const p2019 = await add("question_paper", "Paper 2019", 2019);
      expect(await titles("question_paper")).toEqual(["Paper 2024", "Paper 2022", "Paper 2019"]);
      // Same year: by title.
      const p2024b = await add("question_paper", "Paper 2024 Back", 2024);
      expect(await titles("question_paper")).toEqual(["Paper 2024", "Paper 2024 Back", "Paper 2022", "Paper 2019"]);

      // Notes: the whole subject first, then by unit.
      await add("note", "Unit 2 notes", null, 2);
      await add("note", "Unit 1 notes", null, 1);
      await add("note", "Complete notes", null);
      await add("note", "Unit 3 notes", null, 3);
      expect(await titles("note")).toEqual(["Complete notes", "Unit 1 notes", "Unit 2 notes", "Unit 3 notes"]);

      // A saved order sticks, and a new paper goes before the first one that
      // comes after it by year, without undoing the rest.
      await writeResourceOrder(tx, [p2022, p2024, p2024b, p2019]);
      expect(await titles("question_paper")).toEqual(["Paper 2022", "Paper 2024", "Paper 2024 Back", "Paper 2019"]);
      const p2020 = await add("question_paper", "Paper 2020", 2020);
      expect(await titles("question_paper")).toEqual([
        "Paper 2022",
        "Paper 2024",
        "Paper 2024 Back",
        "Paper 2020",
        "Paper 2019",
      ]);

      // The default order back (newest year first).
      expect(await defaultOrderIds(tx, subject.id, "question_paper")).toEqual([p2024, p2024b, p2022, p2020, p2019]);

      throw new Rollback();
    });
    await expect(run).rejects.toBeInstanceOf(Rollback);
  });
});

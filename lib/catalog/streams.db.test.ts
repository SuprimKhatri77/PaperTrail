import { describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * Everything happens in a transaction that is rolled back.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

class Rollback extends Error {}

/** The Postgres constraint a failed statement broke (Drizzle wraps the error). */
function constraintOf(error: unknown) {
  const pg = (error as { cause?: { constraint_name?: string } }).cause ?? (error as { constraint_name?: string });
  return pg.constraint_name;
}

describe.skipIf(!hasDb)("class streams (database)", () => {
  test("a subject joins only its own class's streams, and search matches stream names", async () => {
    const { db } = await import("@/lib/db");
    const { classStreams, schoolClasses, subjects, subjectStreams } = await import("@/lib/db/schema");
    const { and, asc, eq, inArray, sql } = await import("drizzle-orm");
    const { subjectStreamsVector } = await import("./stream-search");
    const suffix = crypto.randomUUID().slice(0, 8);

    const run = db.transaction(async (tx) => {
      // Grade is unique, so take two that are free in this database.
      const taken = new Set((await tx.select({ grade: schoolClasses.grade }).from(schoolClasses)).map((r) => r.grade));
      const [gradeA, gradeB] = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].filter((grade) => !taken.has(grade));
      if (!gradeB) throw new Error("Need two free school class grades for the test");
      const [classA, classB] = await tx
        .insert(schoolClasses)
        .values([
          { slug: `streams-a-${suffix}`, name: `Streams A ${suffix}`, grade: gradeA },
          { slug: `streams-b-${suffix}`, name: `Streams B ${suffix}`, grade: gradeB },
        ])
        .returning({ id: schoolClasses.id });
      const [science, management, otherClass] = await tx
        .insert(classStreams)
        .values([
          { classId: classA.id, slug: "science", name: "Science", position: 0 },
          { classId: classA.id, slug: "management", name: "Management", position: 1 },
          { classId: classB.id, slug: "science", name: "Science", position: 0 },
        ])
        .returning({ id: classStreams.id });
      const [physics, maths] = await tx
        .insert(subjects)
        .values([
          { classId: classA.id, slug: "physics", name: "Physics" },
          { classId: classA.id, slug: "maths", name: "Maths" },
          { classId: classA.id, slug: "english", name: "English" },
          { classId: classB.id, slug: "history", name: "History" },
        ])
        .returning({ id: subjects.id });
      await tx.insert(subjectStreams).values([
        { subjectId: physics.id, streamId: science.id, classId: classA.id },
        { subjectId: maths.id, streamId: science.id, classId: classA.id },
        { subjectId: maths.id, streamId: management.id, classId: classA.id },
      ]);

      // Another class's stream: refused whichever class the row claims.
      const refused = async (classId: string) =>
        tx
          .transaction((sp) =>
            sp.insert(subjectStreams).values({ subjectId: physics.id, streamId: otherClass.id, classId }),
          )
          .then(
            () => "accepted",
            (error: unknown) => constraintOf(error),
          );
      expect(await refused(classA.id)).toBe("subject_streams_stream_fk");
      expect(await refused(classB.id)).toBe("subject_streams_subject_fk");

      // Stream names match; a subject in no stream (English) matches all of its class's streams.
      const matching = async (word: string) =>
        (
          await tx
            .select({ name: subjects.name })
            .from(subjects)
            .where(
              and(
                inArray(subjects.classId, [classA.id, classB.id]),
                sql`${subjectStreamsVector} @@ to_tsquery('simple', ${`${word}:*`})`,
              ),
            )
            .orderBy(asc(subjects.name))
        ).map((row) => row.name);
      // History is in none of class B's streams, so it's common to them (Science) too.
      expect(await matching("science")).toEqual(["English", "History", "Maths", "Physics"]);
      expect(await matching("manage")).toEqual(["English", "Maths"]);
      // A class without streams gives its subjects no stream words.
      await tx.delete(classStreams).where(eq(classStreams.id, otherClass.id));
      expect(await matching("science")).toEqual(["English", "Maths", "Physics"]);

      // Deleting a stream unlinks its subjects; the subjects stay.
      await tx.delete(classStreams).where(eq(classStreams.id, science.id));
      const left = await tx
        .select({ subjectId: subjectStreams.subjectId })
        .from(subjectStreams)
        .where(eq(subjectStreams.classId, classA.id));
      expect(left).toEqual([{ subjectId: maths.id }]);
      expect(await tx.$count(subjects, eq(subjects.classId, classA.id))).toBe(3);

      throw new Rollback();
    });

    await expect(run).rejects.toBeInstanceOf(Rollback);
  });
});

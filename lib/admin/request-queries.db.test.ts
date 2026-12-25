import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasDb)("paper requests in the admin (database)", () => {
  let cleanup = async () => {};
  let before = { requests: 0, asks: 0 };
  const ids = { empty: "", gappy: "", covered: "" };

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { paperRequests, programs, resources, subjectPaperRequests, subjects, universities } =
      await import("@/lib/db/schema");
    const { eq, inArray } = await import("drizzle-orm");
    const { countOpenPaperRequests } = await import("./request-queries");
    before = await countOpenPaperRequests();

    const [university] = await db
      .insert(universities)
      .values({ slug: `requests-${suffix}`, name: `Requests test ${suffix}`, shortName: "RT" })
      .returning({ id: universities.id });
    const [program] = await db
      .insert(programs)
      .values({
        universityId: university.id,
        slug: "p",
        name: "P",
        shortName: "P",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning({ id: programs.id });
    cleanup = async () => {
      // Requests go with their subjects (cascade); resources don't.
      const mine = db.select({ id: subjects.id }).from(subjects).where(eq(subjects.programId, program.id));
      await db.delete(resources).where(inArray(resources.subjectId, mine));
      await db.delete(subjects).where(eq(subjects.programId, program.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
    };
    const [empty, gappy, covered] = await db
      .insert(subjects)
      .values([
        { programId: program.id, term: 1, slug: "empty", name: "Empty" },
        { programId: program.id, term: 1, slug: "gappy", name: "Gappy" },
        { programId: program.id, term: 1, slug: "covered", name: "Covered" },
      ])
      .returning({ id: subjects.id });
    Object.assign(ids, { empty: empty.id, gappy: gappy.id, covered: covered.id });

    const paper = (subjectId: string, year: number) => ({
      subjectId,
      kind: "question_paper" as const,
      slug: `${year}`,
      title: `${year}`,
      year,
      status: "published" as const,
      publishedAt: new Date(),
    });
    await db.insert(resources).values([paper(gappy.id, 2022), paper(covered.id, 2023)]);
    // A note doesn't count as a paper: Empty still has none.
    await db.insert(resources).values({
      subjectId: empty.id,
      kind: "note",
      slug: "n",
      title: "N",
      status: "published",
      publishedAt: new Date(),
    });

    await db.insert(paperRequests).values([
      { subjectId: gappy.id, year: 2024, count: 3 },
      // Covered by its 2022 paper: closed.
      { subjectId: gappy.id, year: 2022, count: 9 },
    ]);
    await db.insert(subjectPaperRequests).values([
      { subjectId: empty.id, count: 5 },
      // Asked while it had no papers; it has one now: closed.
      { subjectId: covered.id, count: 7 },
    ]);
  });

  afterAll(() => cleanup());

  test("lists open requests of both kinds, most wanted first, any year as a null year", async () => {
    const { listPaperRequestsForAdmin } = await import("./request-queries");

    const { rows, total } = await listPaperRequestsForAdmin({ q: suffix });
    expect(total).toBe(2);
    expect(rows.map((row) => [row.subject.id, row.year, row.count])).toEqual([
      [ids.empty, null, 5],
      [ids.gappy, 2024, 3],
    ]);
    expect(rows[0].university?.name).toBe(`Requests test ${suffix}`);
  });

  test("pages through the mixed list", async () => {
    const { listPaperRequestsForAdmin } = await import("./request-queries");

    const second = await listPaperRequestsForAdmin({ q: suffix, page: 2, limit: 1 });
    expect(second.total).toBe(2);
    expect(second.rows.map((row) => row.year)).toEqual([2024]);
  });

  test("the overview counts both kinds, open ones only", async () => {
    const { countOpenPaperRequests } = await import("./request-queries");

    const after = await countOpenPaperRequests();
    expect(after.requests - before.requests).toBe(2);
    expect(after.asks - before.asks).toBe(8);
  });
});

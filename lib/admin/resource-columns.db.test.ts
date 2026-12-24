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

describe.skipIf(!hasDb)("paper addresses (database)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const ids = { university: "", program: "", subjectA: "", subjectB: "", resources: [] as string[] };

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { eq, inArray } = await import("drizzle-orm");
    if (ids.resources.length) await db.delete(resources).where(inArray(resources.id, ids.resources));
    if (ids.program) await db.delete(subjects).where(eq(subjects.programId, ids.program));
    if (ids.program) await db.delete(programs).where(eq(programs.id, ids.program));
    if (ids.university) await db.delete(universities).where(eq(universities.id, ids.university));
  });

  test("an old address redirects to where the paper lives now, until another paper takes it", async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const { claimAddress, recordAddressChange } = await import("./resource-columns");
    const { findMovedResource } = await import("@/lib/catalog/queries");

    const [university] = await db
      .insert(universities)
      .values({ slug: `addr-${suffix}`, name: `Address test ${suffix}` })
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
    const [subjectA, subjectB] = await db
      .insert(subjects)
      .values([
        { programId: program.id, term: 1, slug: "maths", name: "Maths" },
        { programId: program.id, term: 2, slug: "stats", name: "Stats" },
      ])
      .returning({ id: subjects.id });
    const pathA = {
      kind: "program",
      university: `addr-${suffix}`,
      program: "bca",
      term: "semester-1",
      subject: "maths",
    } as const;
    const base = { kind: "question_paper" as const, title: "Paper", status: "published" as const };
    const [paper] = await db
      .insert(resources)
      .values({ ...base, subjectId: subjectA.id, slug: "2024", year: 2024, publishedAt: new Date() })
      .returning({ id: resources.id });
    ids.resources.push(paper.id);

    // Nothing moved yet.
    expect(await findMovedResource(pathA, "2024")).toBeNull();

    // The admin types a new address.
    await db.update(resources).set({ slug: "2023-2024" }).where(eq(resources.id, paper.id));
    await recordAddressChange(
      db,
      paper.id,
      { subjectId: subjectA.id, slug: "2024" },
      { subjectId: subjectA.id, slug: "2023-2024" },
    );
    expect(String(await findMovedResource(pathA, "2024"))).toBe(`/u/addr-${suffix}/bca/semester-1/maths/2023-2024`);

    // Then moves it to another subject: both old addresses follow it there.
    await db.update(resources).set({ subjectId: subjectB.id }).where(eq(resources.id, paper.id));
    await recordAddressChange(
      db,
      paper.id,
      { subjectId: subjectA.id, slug: "2023-2024" },
      { subjectId: subjectB.id, slug: "2023-2024" },
    );
    const now = `/u/addr-${suffix}/bca/semester-2/stats/2023-2024`;
    expect(String(await findMovedResource(pathA, "2024"))).toBe(now);
    expect(String(await findMovedResource(pathA, "2023-2024"))).toBe(now);

    // Saving without a change records nothing new.
    await recordAddressChange(
      db,
      paper.id,
      { subjectId: subjectB.id, slug: "2023-2024" },
      { subjectId: subjectB.id, slug: "2023-2024" },
    );
    expect(await findMovedResource({ ...pathA, term: "semester-2", subject: "stats" }, "2023-2024")).toBeNull();

    // A new paper at an old address takes it over.
    const [newer] = await db
      .insert(resources)
      .values({ ...base, subjectId: subjectA.id, slug: "2024", year: 2024, publishedAt: new Date() })
      .returning({ id: resources.id });
    ids.resources.push(newer.id);
    await claimAddress(db, { subjectId: subjectA.id, slug: "2024" });
    expect(await findMovedResource(pathA, "2024")).toBeNull();

    // A paper moved back to drafts no longer redirects.
    await db.update(resources).set({ status: "draft", publishedAt: null }).where(eq(resources.id, paper.id));
    expect(await findMovedResource(pathA, "2023-2024")).toBeNull();
  });
});

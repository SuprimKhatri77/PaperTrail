import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/* Runs against a real database; skipped when the env is not loaded. */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasDb)("catalog edits list (database)", () => {
  let cleanup = async () => {};
  const ids = { resource: "", subject: "", gone: crypto.randomUUID() };

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { catalogEdits, programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { eq, inArray } = await import("drizzle-orm");

    const [university] = await db
      .insert(universities)
      .values({ slug: `edit-uni-${suffix}`, name: `Edit University ${suffix}` })
      .returning();
    const [program] = await db
      .insert(programs)
      .values({
        universityId: university.id,
        slug: "edit-program",
        name: "Edit Program",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning();
    const [subject] = await db
      .insert(subjects)
      .values({ programId: program.id, term: 1, slug: "edit-subject", name: `Edit Subject ${suffix}` })
      .returning();
    const [resource] = await db
      .insert(resources)
      .values({ subjectId: subject.id, kind: "note", slug: "edit-note", title: `Edit Paper ${suffix}` })
      .returning();
    ids.resource = resource.id;
    ids.subject = subject.id;

    const rows = await db
      .insert(catalogEdits)
      .values([
        {
          target: "resource",
          targetId: resource.id,
          changes: { year: { from: 2078, to: 2079 } },
          reason: `fixed year ${suffix}`,
          madeBy: "test",
          createdAt: new Date("2030-01-01T00:00:00Z"),
        },
        {
          target: "subject",
          targetId: subject.id,
          changes: { code: { from: null, to: "BCA101" } },
          reason: `added code ${suffix}`,
          madeBy: "test",
          createdAt: new Date("2030-01-02T00:00:00Z"),
        },
        {
          target: "resource",
          targetId: ids.gone,
          changes: { title: { from: "Old", to: "New" } },
          reason: `deleted target ${suffix}`,
          madeBy: "test",
          createdAt: new Date("2030-01-03T00:00:00Z"),
        },
      ])
      .returning({ id: catalogEdits.id });

    cleanup = async () => {
      await db.delete(catalogEdits).where(
        inArray(
          catalogEdits.id,
          rows.map((row) => row.id),
        ),
      );
      await db.delete(resources).where(eq(resources.id, resource.id));
      await db.delete(subjects).where(eq(subjects.programId, program.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
    };
  });

  afterAll(() => cleanup());

  test("lists newest first with the target's title and subject", async () => {
    const { listCatalogEditsForAdmin } = await import("./edit-queries");
    const { rows, total } = await listCatalogEditsForAdmin({ q: suffix });

    expect(total).toBe(3);
    expect(rows.map((row) => row.reason)).toEqual([
      `deleted target ${suffix}`,
      `added code ${suffix}`,
      `fixed year ${suffix}`,
    ]);
    expect(rows[0]).toMatchObject({ targetTitle: null, contextName: null });
    expect(rows[1]).toMatchObject({ targetTitle: `Edit Subject ${suffix}`, contextName: null });
    expect(rows[2]).toMatchObject({ targetTitle: `Edit Paper ${suffix}`, contextName: `Edit Subject ${suffix}` });
  });

  test("search needs every word and matches reason, title or subject", async () => {
    const { listCatalogEditsForAdmin } = await import("./edit-queries");

    const byReason = await listCatalogEditsForAdmin({ q: `ADDED code ${suffix}` });
    expect(byReason.rows.map((row) => row.targetId)).toEqual([ids.subject]);

    const byTitle = await listCatalogEditsForAdmin({ q: `edit paper ${suffix}` });
    expect(byTitle.rows.map((row) => row.targetId)).toEqual([ids.resource]);

    const none = await listCatalogEditsForAdmin({ q: `${suffix} nonexistentword` });
    expect(none.total).toBe(0);
  });
});

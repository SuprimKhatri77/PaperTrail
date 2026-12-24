import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against real Postgres + Redis (CI, or locally with
 * `bun test --env-file=.env.local lib/catalog`). Skipped without the env.
 */
const hasServices = Boolean(
  process.env.DATABASE_URL && process.env.UPSTASH_REDIS_REST_URL && process.env.BETTER_AUTH_SECRET,
);
const suffix = crypto.randomUUID().slice(0, 8);

describe.skipIf(!hasServices)("counters (database + redis)", () => {
  let cleanup = async () => {};
  let resourceId = "";

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, resources, subjects, universities } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");

    const [university] = await db
      .insert(universities)
      .values({ slug: `counter-uni-${suffix}`, name: `Counter University ${suffix}` })
      .returning();
    const [program] = await db
      .insert(programs)
      .values({
        universityId: university.id,
        slug: "p",
        name: "P",
        level: "bachelor",
        termSystem: "semester",
        termCount: 2,
      })
      .returning();
    const [subject] = await db
      .insert(subjects)
      .values({ programId: program.id, term: 1, slug: "s", name: "S" })
      .returning();
    const [resource] = await db
      .insert(resources)
      .values({
        subjectId: subject.id,
        kind: "question_paper",
        slug: "2024",
        title: "2024",
        year: 2024,
        status: "published",
        publishedAt: new Date(),
        updatedAt: new Date("2020-01-01T00:00:00Z"),
      })
      .returning();
    resourceId = resource.id;

    cleanup = async () => {
      await db.delete(resources).where(eq(resources.id, resource.id));
      await db.delete(subjects).where(eq(subjects.id, subject.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
    };
  });

  afterAll(() => cleanup());

  test("dedupes per visitor and flushes totals in one update", async () => {
    const { recordHit, flushCountersIfDue } = await import("./counters");
    const { redis, redisKey } = await import("@/lib/redis");
    const { db } = await import("@/lib/db");
    const { resources } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");

    const visitorA = `test-a-${suffix}`;
    const visitorB = `test-b-${suffix}`;

    expect(await recordHit("view", resourceId, visitorA)).toBe(true);
    expect(await recordHit("view", resourceId, visitorA)).toBe(false); // same visitor, deduped
    expect(await recordHit("view", resourceId, visitorB)).toBe(true);
    expect(await recordHit("download", resourceId, visitorA)).toBe(true);

    // Another flush may have run in the last minute; take the lock over.
    await redis.del(redisKey("{pt:counters}:lock"));
    await flushCountersIfDue();

    const [row] = await db
      .select({ views: resources.viewCount, downloads: resources.downloadCount, updatedAt: resources.updatedAt })
      .from(resources)
      .where(eq(resources.id, resourceId));
    expect(row.views).toBe(2);
    expect(row.downloads).toBe(1);
    // Counting must not look like an edit.
    expect(row.updatedAt.toISOString()).toBe("2020-01-01T00:00:00.000Z");

    // Nothing left pending for this resource and no batch stuck mid-flush.
    expect(await redis.hget(redisKey("{pt:counters}:pending"), `v:${resourceId}`)).toBeNull();
    expect(await redis.exists(redisKey("{pt:counters}:flushing"))).toBe(0);
  });
});

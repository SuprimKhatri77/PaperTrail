import { afterAll, beforeAll, describe, expect, test } from "bun:test";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The rows are dated in 2000 and `now` is set just after, so a run can only
 * ever reach these rows, never real pending uploads.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);
const day = 24 * 60 * 60 * 1000;
const now = new Date("2000-01-10T00:00:00Z");

describe.skipIf(!hasDb)("cleanUpAbandonedUploads (database)", () => {
  let userId = "";
  const key = (name: string) => `test-${suffix}-${name}`;

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { user } = await import("@/lib/db/schema");
    const [row] = await db
      .insert(user)
      .values({ name: "Cleanup test", email: `cleanup-${suffix}@example.com` })
      .returning();
    userId = row.id;
  });

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { user } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    // Cascades to the test's pending_uploads.
    await db.delete(user).where(eq(user.id, userId));
  });

  async function seed(entries: [name: string, ageMs: number][]) {
    const { db } = await import("@/lib/db");
    const { pendingUploads } = await import("@/lib/db/schema");
    await db.insert(pendingUploads).values(
      entries.map(([name, age]) => ({
        storageKey: key(name),
        url: `https://example.test/${name}`,
        name: `${name}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 1,
        uploadedBy: userId,
        createdAt: new Date(now.getTime() - age),
      })),
    );
  }

  async function remaining() {
    const { db } = await import("@/lib/db");
    const { pendingUploads } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const rows = await db
      .select({ key: pendingUploads.storageKey })
      .from(pendingUploads)
      .where(eq(pendingUploads.uploadedBy, userId));
    return rows.map((row) => row.key).sort();
  }

  test("keeps the rows when storage does not confirm the delete", async () => {
    const { cleanUpAbandonedUploads } = await import("./cleanup");
    await seed([
      ["old-a", 2 * day],
      ["fresh-a", 60 * 60 * 1000],
    ]);

    const result = await cleanUpAbandonedUploads({ now, deleteFiles: async () => false });
    expect(result).toEqual({ deleted: 0, failed: true });
    expect(await remaining()).toEqual([key("fresh-a"), key("old-a")]);
  });

  test("deletes files and rows older than a day, and nothing newer", async () => {
    const { cleanUpAbandonedUploads } = await import("./cleanup");
    await seed([["old-b", 3 * day]]);

    const asked: string[] = [];
    const result = await cleanUpAbandonedUploads({
      now,
      deleteFiles: async (files) => {
        asked.push(...files.map((file) => file.key));
        return true;
      },
    });
    expect(result).toEqual({ deleted: 2, failed: false });
    expect(asked.sort()).toEqual([key("old-a"), key("old-b")]);
    expect(await remaining()).toEqual([key("fresh-a")]);
  });
});

describe.skipIf(!hasDb)("cleanUpAbandonedUploads, student uploads (database)", () => {
  const key = (name: string) => `test-${suffix}-student-${name}`;

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { submissionUploads } = await import("@/lib/db/schema");
    const { like } = await import("drizzle-orm");
    await db.delete(submissionUploads).where(like(submissionUploads.storageKey, key("%")));
  });

  test("also deletes files students uploaded but never sent", async () => {
    const { db } = await import("@/lib/db");
    const { submissionUploads } = await import("@/lib/db/schema");
    const { like } = await import("drizzle-orm");
    const { cleanUpAbandonedUploads } = await import("./cleanup");
    await db.insert(submissionUploads).values(
      [
        ["old", 2 * day],
        ["fresh", 60 * 60 * 1000],
      ].map(([name, age]) => ({
        storageKey: key(name as string),
        url: `https://example.test/${name}`,
        name: `${name}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 1,
        createdAt: new Date(now.getTime() - (age as number)),
      })),
    );

    const asked: string[] = [];
    await cleanUpAbandonedUploads({
      now,
      deleteFiles: async (files) => {
        asked.push(...files.map((file) => file.key));
        return true;
      },
    });
    expect(asked).toContain(key("old"));
    expect(asked).not.toContain(key("fresh"));
    const left = await db
      .select({ key: submissionUploads.storageKey })
      .from(submissionUploads)
      .where(like(submissionUploads.storageKey, key("%")));
    expect(left.map((row) => row.key)).toEqual([key("fresh")]);
  });
});

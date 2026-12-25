import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";

/*
 * Uploads and filing against a real database (CI, or locally with
 * `bun test --env-file=.env.local lib/storage`), with R2 faked in memory:
 * these check what is recorded and moved, not R2 itself.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
const suffix = crypto.randomUUID().slice(0, 8);

type Stored = { bytes: Uint8Array; contentType: string; downloadName?: string };
const bucket = new Map<string, Stored>();
const pdfBytes = new TextEncoder().encode("%PDF-1.7 a test paper");

mock.module("./r2", () => ({
  StorageNotConfigured: class extends Error {},
  storageReady: () => true,
  publicFileUrl: (key: string) => `https://files-test.hernehoraa.com/${key}`,
  inThisBucket: (key: string, url: string) => url === `https://files-test.hernehoraa.com/${key}`,
  signedUploadUrl: async (key: string) => `https://r2.test/${key}?signed`,
  statFile: async (key: string) => {
    const file = bucket.get(key);
    return file ? { size: file.bytes.byteLength, contentType: file.contentType } : null;
  },
  readFileStart: async (key: string, bytes = 16) => bucket.get(key)!.bytes.slice(0, bytes),
  putFile: async (key: string, body: Uint8Array, headers: { contentType: string; downloadName?: string }) => {
    bucket.set(key, { bytes: new Uint8Array(body), ...headers });
  },
  copyFile: async (from: string, to: string, headers: { contentType: string; downloadName?: string }) => {
    const file = bucket.get(from);
    if (!file) throw new Error("no such file");
    bucket.set(to, { bytes: file.bytes, ...headers });
  },
  deleteR2Files: async (keys: string[]) => {
    for (const key of keys) bucket.delete(key);
    return true;
  },
}));

describe.skipIf(!hasDb)("uploads and filing (database, fake R2)", () => {
  let cleanup = async () => {};
  let userId = "";
  let subjectId = "";

  beforeAll(async () => {
    const { db } = await import("@/lib/db");
    const { programs, subjects, universities, user } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const [admin] = await db
      .insert(user)
      .values({ name: "Filing test", email: `filing-${suffix}@example.com` })
      .returning();
    userId = admin.id;
    const [university] = await db
      .insert(universities)
      .values({ slug: `filing-uni-${suffix}`, name: `Filing University ${suffix}`, shortName: "FU" })
      .returning();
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
      .returning();
    const [subject] = await db
      .insert(subjects)
      .values({ programId: program.id, term: 5, slug: "numerical-method", name: "Numerical Method" })
      .returning();
    subjectId = subject.id;
    cleanup = async () => {
      const { resources } = await import("@/lib/db/schema");
      await db.delete(resources).where(eq(resources.subjectId, subject.id));
      await db.delete(subjects).where(eq(subjects.id, subject.id));
      await db.delete(programs).where(eq(programs.id, program.id));
      await db.delete(universities).where(eq(universities.id, university.id));
      await db.delete(user).where(eq(user.id, admin.id));
    };
  });

  afterAll(() => cleanup());
  beforeEach(() => bucket.clear());

  async function paperWith(file: { key: string; url: string; name: string; size: number }) {
    const { db } = await import("@/lib/db");
    const { resourceFiles, resources } = await import("@/lib/db/schema");
    const [resource] = await db
      .insert(resources)
      .values({
        subjectId,
        kind: "question_paper",
        slug: `2024-fall-${crypto.randomUUID().slice(0, 6)}`,
        title: "2024 Fall",
        year: 2024,
        status: "published",
        publishedAt: new Date(),
      })
      .returning();
    await db.insert(resourceFiles).values({
      resourceId: resource.id,
      kind: "pdf",
      storageKey: file.key,
      url: file.url,
      name: file.name,
      mimeType: "application/pdf",
      sizeBytes: file.size,
    });
    return resource;
  }

  async function filesOf(resourceId: string) {
    const { db } = await import("@/lib/db");
    const { resourceFiles } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    return db.select().from(resourceFiles).where(eq(resourceFiles.resourceId, resourceId));
  }

  test("a checked upload is recorded for the admin who sent it", async () => {
    const { completeUploads, signUploads } = await import("./uploads");
    const [signed] = await signUploads("resource", [{ type: "application/pdf", size: pdfBytes.byteLength }]);
    expect(signed.key).toMatch(/^uploads\/resource\/[0-9a-f-]{36}\.pdf$/);
    bucket.set(signed.key, { bytes: pdfBytes, contentType: "application/pdf" });

    const [done] = await completeUploads("resource", [{ key: signed.key, name: "document (1).pdf" }], userId);
    const key = signed.key.replace("uploads/resource/", "incoming/");
    expect(done).toEqual({ key, name: "document (1).pdf", size: pdfBytes.byteLength });
    // Moved out of uploads/, which the bucket empties daily.
    expect(bucket.has(signed.key)).toBe(false);
    expect(bucket.has(key)).toBe(true);
    const { db } = await import("@/lib/db");
    const { pendingUploads } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(pendingUploads).where(eq(pendingUploads.storageKey, key));
    expect(row).toMatchObject({
      uploadedBy: userId,
      mimeType: "application/pdf",
      url: `https://files-test.hernehoraa.com/${key}`,
    });
    await db.delete(pendingUploads).where(eq(pendingUploads.storageKey, key));
  });

  test("a file of another form, or not uploaded at all, is refused", async () => {
    const { completeUploads } = await import("./uploads");
    const key = `uploads/submission/${crypto.randomUUID()}.pdf`;
    expect(completeUploads("resource", [{ key, name: "x.pdf" }], userId)).rejects.toThrow(/not uploads of this form/);
    expect(completeUploads("submission", [{ key, name: "x.pdf" }], null)).rejects.toThrow(/did not finish/);
  });

  test("a file that isn't what it says is deleted, not recorded", async () => {
    const { completeUploads, signUploads, UploadRefused } = await import("./uploads");
    const [signed] = await signUploads("submission", [{ type: "application/pdf", size: 20 }]);
    bucket.set(signed.key, { bytes: new TextEncoder().encode("<html><script>"), contentType: "application/pdf" });
    expect(completeUploads("submission", [{ key: signed.key, name: "x.pdf" }], null)).rejects.toBeInstanceOf(
      UploadRefused,
    );
    await Bun.sleep(10);
    expect(bucket.has(signed.key)).toBe(false);
  });

  test("signing refuses other types, big files, and a PDF with other files", async () => {
    const { signUploads } = await import("./uploads");
    expect(signUploads("resource", [{ type: "text/html", size: 10 }])).rejects.toThrow(/Only PDFs/);
    expect(signUploads("resource", [{ type: "application/pdf", size: 21 * 1024 * 1024 }])).rejects.toThrow(/20 MB/);
    expect(signUploads("resource", [{ type: "image/jpeg", size: 6 * 1024 * 1024 }])).rejects.toThrow(/5 MB/);
    expect(
      signUploads("resource", [
        { type: "application/pdf", size: 10 },
        { type: "image/png", size: 10 },
      ]),
    ).rejects.toThrow(/one PDF/);
  });

  test.skipIf(!process.env.FILES_URL)(
    "storage counts this bucket's files only, and signing stops past 9 GB",
    async () => {
      const { db } = await import("@/lib/db");
      const { pendingUploads } = await import("@/lib/db/schema");
      const { inArray } = await import("drizzle-orm");
      const { env } = await import("@/lib/env");
      const { hasRoomFor, storageCapBytes, storedBytes } = await import("./quota");
      const { screenshotBudgetBytes } = await import("@/lib/seo/og-screenshots");
      const { signUploads } = await import("./uploads");
      const { unfinishedStudentBytes } = await import("@/lib/submissions/student-storage");

      const before = await storedBytes();
      // Students' uploads signed but not completed count too (other tests leave some in the local Redis).
      const unfinished = await unfinishedStudentBytes();
      const row = (storageKey: string, sizeBytes: number, origin = env.FILES_URL) => ({
        storageKey,
        url: `${origin}/${storageKey}`,
        name: "big.pdf",
        mimeType: "application/pdf",
        sizeBytes,
        uploadedBy: userId,
      });
      // A file on UploadThing doesn't count, even with a "/" in its key (like the seeded ones).
      const keys = [
        `demo/${suffix}-on-uploadthing.pdf`,
        ...[1, 2, 3, 4, 5].map((n) => `incoming/${suffix}-big-${n}.pdf`),
      ];
      await db
        .insert(pendingUploads)
        .values([row(keys[0], 1_000_000, "https://e2e.ufs.sh/f"), ...keys.slice(1).map((key) => row(key, 1_000))]);
      try {
        expect(await storedBytes()).toBe(before + 5_000);
        // The share screenshots' reserved space counts as stored.
        const counted = before + unfinished + screenshotBudgetBytes + 5_000;
        expect(await hasRoomFor(10, counted + 10)).toBe(true);
        expect(await hasRoomFor(11, counted + 10)).toBe(false);

        // Fill storage to just under the cap: a small upload fits, one more byte doesn't.
        const fill = storageCapBytes - before - unfinished - screenshotBudgetBytes - 5_000 - 100;
        const chunks = Math.ceil(fill / 2_000_000_000);
        const fillKeys = Array.from({ length: chunks }, (_, n) => `incoming/${suffix}-fill-${n}.pdf`);
        keys.push(...fillKeys);
        await db
          .insert(pendingUploads)
          .values(
            fillKeys.map((key, n) => row(key, n < chunks - 1 ? 2_000_000_000 : fill - 2_000_000_000 * (chunks - 1))),
          );
        expect(await signUploads("resource", [{ type: "application/pdf", size: 100 }])).toHaveLength(1);
        await expect(signUploads("submission", [{ type: "application/pdf", size: 101 }])).rejects.toMatchObject({
          status: 507,
          message: expect.stringMatching(/storage is nearly full/),
        });
      } finally {
        await db.delete(pendingUploads).where(inArray(pendingUploads.storageKey, keys));
      }
    },
  );

  test.skipIf(!process.env.FILES_URL)(
    "students' files waiting for review have their own budget, counted on this bucket",
    async () => {
      const { db } = await import("@/lib/db");
      const { submissionUploads } = await import("@/lib/db/schema");
      const { inArray } = await import("drizzle-orm");
      const { env } = await import("@/lib/env");
      const { studentHasRoomFor, studentStoredBytes, unfinishedStudentBytes } =
        await import("@/lib/submissions/student-storage");

      const before = (await studentStoredBytes()) + (await unfinishedStudentBytes());
      const keys = [`submissions/${suffix}-a.pdf`, `submissions/${suffix}-b.pdf`, `demo/${suffix}-ut.pdf`];
      const row = (storageKey: string, sizeBytes: number, origin = env.FILES_URL) => ({
        storageKey,
        url: `${origin}/${storageKey}`,
        name: "sent.pdf",
        mimeType: "application/pdf",
        sizeBytes,
      });
      await db
        .insert(submissionUploads)
        .values([row(keys[0], 3_000), row(keys[1], 2_000), row(keys[2], 1_000_000, "https://e2e.ufs.sh/f")]);
      try {
        // Only this bucket's files count, not UploadThing's.
        expect(await studentStoredBytes()).toBeGreaterThanOrEqual(5_000);
        expect(await studentHasRoomFor(10, before + 5_010)).toBe(true);
        expect(await studentHasRoomFor(11, before + 5_010)).toBe(false);
      } finally {
        await db.delete(submissionUploads).where(inArray(submissionUploads.storageKey, keys));
      }
    },
  );

  test("an upload is filed under its catalog key with a readable name, and the old key goes", async () => {
    const { fileResource } = await import("./filing");
    const key = `incoming/${crypto.randomUUID()}.pdf`;
    bucket.set(key, { bytes: pdfBytes, contentType: "application/pdf" });
    const paper = await paperWith({
      key,
      url: `https://files-test.hernehoraa.com/${key}`,
      name: "document (1).pdf",
      size: pdfBytes.byteLength,
    });

    let changed = 0;
    const result = await fileResource(paper.id, { onChanged: () => changed++ });
    expect(result).toEqual({ filed: 1, already: 0, failed: [] });
    expect(changed).toBe(1);

    const target = `fu/bca/numerical-method/papers/${paper.slug}-${paper.id.replace(/-/g, "").slice(0, 6)}.pdf`;
    const [file] = await filesOf(paper.id);
    expect(file).toMatchObject({
      storageKey: target,
      url: `https://files-test.hernehoraa.com/${target}`,
      name: "numerical-method-2024-fall.pdf",
    });
    expect(bucket.get(target)?.downloadName).toBe("numerical-method-2024-fall.pdf");
    expect(bucket.has(key)).toBe(false);

    // Again: nothing left to do.
    expect(await fileResource(paper.id)).toEqual({ filed: 0, already: 1, failed: [] });
  });

  test("a file on UploadThing is copied over, size checked, and the UploadThing copy is kept", async () => {
    const { fileResource } = await import("./filing");
    const url = `https://e2e-storage.ufs.sh/f/filing-${suffix}`;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) =>
      String(input) === url ? new Response(pdfBytes) : realFetch(input)) as typeof fetch;
    try {
      const good = await paperWith({ key: `filing-${suffix}`, url, name: "document 2.pdf", size: pdfBytes.byteLength });
      expect((await fileResource(good.id)).filed).toBe(1);
      const [file] = await filesOf(good.id);
      expect(file.storageKey.startsWith("fu/bca/numerical-method/papers/")).toBe(true);
      expect(bucket.get(file.storageKey)?.bytes).toEqual(pdfBytes);

      // A short download is not filed: the row keeps its UploadThing link.
      const short = await paperWith({ key: `filing-short-${suffix}`, url, name: "document 3.pdf", size: 999 });
      const result = await fileResource(short.id);
      expect(result.filed).toBe(0);
      expect(result.failed[0].error).toMatch(/expected 999/);
      const [kept] = await filesOf(short.id);
      expect(kept).toMatchObject({ storageKey: `filing-short-${suffix}`, url });

      // A "/" in the key doesn't make it an R2 file (the seeded ones are demo/…): its link decides.
      const seeded = await paperWith({ key: `demo/${suffix}`, url, name: "seeded.pdf", size: pdfBytes.byteLength });
      expect((await fileResource(seeded.id)).filed).toBe(1);
      const [moved] = await filesOf(seeded.id);
      expect(bucket.get(moved.storageKey)?.bytes).toEqual(pdfBytes);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

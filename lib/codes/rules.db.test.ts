import { afterAll, describe, expect, test } from "bun:test";

import { reportWith, writing } from "./test-docs";

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The codes are random, made here, and deleted at the end.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

describe.skipIf(!hasDb)("paid codes (database)", () => {
  const made: string[] = [];

  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const { accessCodes } = await import("@/lib/db/schema");
    const { inArray } = await import("drizzle-orm");
    if (made.length) await db.delete(accessCodes).where(inArray(accessCodes.id, made));
  });

  /** A new active code; returns it as a student would type it. */
  async function makeCode(
    kind: "proposal" | "report" | "internship" = "report",
    tier: "manual" | "ai_prompt" = "manual",
  ) {
    const { db } = await import("@/lib/db");
    const { accessCodes } = await import("@/lib/db/schema");
    const { generateCode, hashCode, normalizeCode } = await import("./code");
    const code = generateCode();
    const raw = normalizeCode(code)!;
    const [row] = await db
      .insert(accessCodes)
      .values({
        codeHash: hashCode(raw, process.env.BETTER_AUTH_SECRET!),
        codeTail: raw.slice(-4),
        documentKind: kind,
        tier,
        createdBy: "test@example.com",
      })
      .returning({ id: accessCodes.id });
    made.push(row!.id);
    return { code, id: row!.id };
  }

  function ourReport(text = writing(1, 1500)) {
    const doc = reportWith(text);
    doc.details.title = "Library Management System";
    doc.details.students = [{ id: "s1", name: "Asha Rai", regNo: "", rollNo: "12" }];
    return doc;
  }

  test("a code works for its own kind of document only, and a typo'd or unknown code is refused", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode("proposal");
    const report = ourReport();
    expect(await applyCode({ code, deviceId: "d1", doc: report, use: "check" })).toEqual({
      ok: false,
      reason: "wrongKind",
    });
    expect((await applyCode({ code: "HH-0000-0000-0000", deviceId: "d1", doc: report, use: "check" })).ok).toBe(false);
    expect(await applyCode({ code: "nope", deviceId: "d1", doc: report, use: "check" })).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  test("typing is forgiving: lower case, spaces, no prefix, O for 0", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode();
    const sloppy = code.slice(3).toLowerCase().replace(/-/g, " ").replace(/0/g, "o");
    expect((await applyCode({ code: sloppy, deviceId: "d1", doc: ourReport(), use: "check" })).ok).toBe(true);
  });

  test("the Write with AI prompt needs the AI prompt tier", async () => {
    const { applyCode } = await import("./rules");
    const manual = await makeCode("report", "manual");
    const ai = await makeCode("report", "ai_prompt");
    expect(await applyCode({ code: manual.code, deviceId: "d1", doc: ourReport(), use: "prompt" })).toEqual({
      ok: false,
      reason: "needsAiPrompt",
    });
    expect((await applyCode({ code: ai.code, deviceId: "d1", doc: ourReport(), use: "prompt" })).ok).toBe(true);
  });

  test("two devices at most; checking a code doesn't use a device up", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode();
    const doc = ourReport();
    expect((await applyCode({ code, deviceId: "laptop", doc, use: "download" })).ok).toBe(true);
    expect((await applyCode({ code, deviceId: "phone", doc, use: "check" })).ok).toBe(true);
    expect((await applyCode({ code, deviceId: "lab-pc", doc, use: "check" })).ok).toBe(true);
    expect((await applyCode({ code, deviceId: "phone", doc, use: "download" })).ok).toBe(true);
    expect(await applyCode({ code, deviceId: "lab-pc", doc, use: "download" })).toEqual({
      ok: false,
      reason: "tooManyDevices",
    });
    // The first two still work.
    expect((await applyCode({ code, deviceId: "laptop", doc, use: "download" })).ok).toBe(true);
  });

  test("the project's own drafts pass as it grows; another group's report is refused", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode();
    const first = writing(1, 1500);
    // An early, short download: too little text to tie the code to yet.
    expect((await applyCode({ code, deviceId: "d1", doc: ourReport(writing(1, 200)), use: "download" })).ok).toBe(true);
    expect((await applyCode({ code, deviceId: "d1", doc: ourReport(first), use: "download" })).ok).toBe(true);
    const grown = `${first} ${writing(9, 2000)}`;
    expect((await applyCode({ code, deviceId: "d1", doc: ourReport(grown), use: "download" })).ok).toBe(true);

    // A friend's report under the same names and title.
    expect(await applyCode({ code, deviceId: "d1", doc: ourReport(writing(2, 3000)), use: "download" })).toEqual({
      ok: false,
      reason: "otherText",
    });
  });

  test("one change to the title or students is allowed (a typo); a second is another project", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode();
    const doc = ourReport();
    expect((await applyCode({ code, deviceId: "d1", doc, use: "download" })).ok).toBe(true);
    // Names in another order, other spacing and case: the same project, no change used.
    const same = ourReport();
    same.details.title = "  library   management system ";
    expect((await applyCode({ code, deviceId: "d1", doc: same, use: "download" })).ok).toBe(true);

    const fixed = ourReport();
    fixed.details.students = [{ id: "s1", name: "Asha Rai", regNo: "", rollNo: "21" }];
    expect((await applyCode({ code, deviceId: "d1", doc: fixed, use: "download" })).ok).toBe(true);
    const other = ourReport();
    other.details.students = [{ id: "s1", name: "Bikash Thapa", regNo: "", rollNo: "30" }];
    expect(await applyCode({ code, deviceId: "d1", doc: other, use: "download" })).toEqual({
      ok: false,
      reason: "otherProject",
    });
  });

  test("a download before the cover has names doesn't use up the one change", async () => {
    const { applyCode } = await import("./rules");
    const { code } = await makeCode();
    const blank = ourReport();
    blank.details.title = "";
    blank.details.students = [];
    expect((await applyCode({ code, deviceId: "d1", doc: blank, use: "download" })).ok).toBe(true);
    // The names go in: the first tie, not a change.
    expect((await applyCode({ code, deviceId: "d1", doc: ourReport(), use: "download" })).ok).toBe(true);
    // So a typo fix is still allowed, once.
    const fixed = ourReport();
    fixed.details.title = "Library Management Systems";
    expect((await applyCode({ code, deviceId: "d1", doc: fixed, use: "download" })).ok).toBe(true);
    const other = ourReport();
    other.details.title = "Hostel Booking";
    expect(await applyCode({ code, deviceId: "d1", doc: other, use: "download" })).toEqual({
      ok: false,
      reason: "otherProject",
    });
  });

  test("downloads stop at the cap, and two at once can't both take the last one", async () => {
    const { db } = await import("@/lib/db");
    const { accessCodes } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const { applyCode } = await import("./rules");
    const { code, id } = await makeCode();
    await db.update(accessCodes).set({ maxDownloads: 2, downloads: 1 }).where(eq(accessCodes.id, id));
    const doc = ourReport();
    const results = await Promise.all([
      applyCode({ code, deviceId: "d1", doc, use: "download" }),
      applyCode({ code, deviceId: "d1", doc, use: "download" }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, reason: "downloadsUsed" });
    const [row] = await db.select().from(accessCodes).where(eq(accessCodes.id, id));
    expect(row!.downloads).toBe(2);
  });

  test("a cancelled code is refused", async () => {
    const { db } = await import("@/lib/db");
    const { accessCodes } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const { applyCode } = await import("./rules");
    const { code, id } = await makeCode();
    await db.update(accessCodes).set({ status: "cancelled" }).where(eq(accessCodes.id, id));
    expect(await applyCode({ code, deviceId: "d1", doc: ourReport(), use: "check" })).toEqual({
      ok: false,
      reason: "cancelled",
    });
  });
});

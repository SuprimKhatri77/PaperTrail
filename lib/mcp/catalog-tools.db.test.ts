import { afterAll, describe, expect, mock, test } from "bun:test";

// Additions refresh the public cache and ping IndexNow, which need a Next request; here they are only counted.
let catalogChanges = 0;
void mock.module("./catalog-changed", () => ({ catalogChanged: () => catalogChanges++ }));
// Filing a new paper under its catalog name runs after the response (after()), so not here; lib/storage tests it.
void mock.module("@/lib/storage/file-later", () => ({ fileLater: () => {} }));
// add_paper stores the PDF in R2; here the store and delete are recorded instead.
const stored: string[] = [];
const deleted: string[] = [];
void mock.module("@/lib/storage/server", () => ({
  storeFile: async (file: File) => {
    const key = `test-${crypto.randomUUID()}`;
    stored.push(file.name);
    return { key, url: `https://files.example.test/${key}`, name: file.name, size: file.size };
  },
  deleteStoredFiles: async (files: { key: string }[]) => {
    deleted.push(...files.map((file) => file.key));
    return true;
  },
}));

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The tools write through the shared connection, so everything the test
 * adds carries a random suffix and is deleted afterwards.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

describe.skipIf(!hasDb)("catalog MCP tools (database)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const source = "https://example.edu.np/course-structure.pdf";
  const created = { university: "", classId: "", subject: "" };

  async function load() {
    const { db } = await import("@/lib/db");
    const schema = await import("@/lib/db/schema");
    const tools = await import("./catalog-tools");
    const drizzle = await import("drizzle-orm");
    return { db, schema, tools, drizzle };
  }

  /** Runs a tool as the MCP route does: its input parsed first. */
  async function run<Result = Record<string, unknown>>(
    tool: { input: { parse: (value: unknown) => unknown }; run: (input: never) => Promise<unknown> },
    args: unknown,
  ) {
    return tool.run(tool.input.parse(args) as never) as Promise<Result>;
  }

  afterAll(async () => {
    const { db, schema, drizzle } = await load();
    const { eq, inArray } = drizzle;
    if (created.subject) await db.delete(schema.resources).where(eq(schema.resources.subjectId, created.subject));
    if (created.university) {
      const programIds = (
        await db
          .select({ id: schema.programs.id })
          .from(schema.programs)
          .where(eq(schema.programs.universityId, created.university))
      ).map((row) => row.id);
      if (programIds.length) {
        await db.delete(schema.subjects).where(inArray(schema.subjects.programId, programIds));
        await db.delete(schema.programs).where(inArray(schema.programs.id, programIds));
      }
      await db.delete(schema.universities).where(eq(schema.universities.id, created.university));
    }
    if (created.classId) {
      await db.delete(schema.subjects).where(eq(schema.subjects.classId, created.classId));
      await db.delete(schema.schoolClasses).where(eq(schema.schoolClasses.id, created.classId));
    }
    await db.delete(schema.catalogEdits).where(drizzle.like(schema.catalogEdits.reason, `%${suffix}%`));
  });

  test("adds a university, a program and its subjects, skipping ones already there", async () => {
    const { db, schema, tools, drizzle } = await load();
    const before = catalogChanges;

    const university = await run<{ id: string; slug: string }>(tools.createUniversity, {
      name: `Catalogtest University ${suffix}`,
      shortName: "CTU",
      source,
      reason: `A test university ${suffix}`,
    });
    created.university = university.id;
    expect(university.slug).toBe(`catalogtest-university-${suffix}`);
    await expect(
      run(tools.createUniversity, { name: `Catalogtest University ${suffix}`, source, reason: `Again ${suffix}` }),
    ).rejects.toThrow("already has the address");

    const program = await run<{ id: string; slug: string }>(tools.createProgram, {
      universityId: university.id,
      name: "Bachelor of Computer Applications",
      shortName: "BCA",
      level: "bachelor",
      termSystem: "semester",
      termCount: 8,
      source,
      reason: `The program ${suffix}`,
    });
    expect(program.slug).toBe("bca");

    const first = await run<{ added: number; skipped: unknown[] }>(tools.addSubjects, {
      programId: program.id,
      subjects: [
        { term: 1, name: "Mathematics-I", code: "BCA 104" },
        { term: 1, name: "Digital Logic", code: "BCA 103" },
        { term: 2, name: "Mathematics-II", code: "BCA 154" },
      ],
      source,
      reason: `Semesters 1 and 2 ${suffix}`,
    });
    expect(first).toMatchObject({ added: 3, skipped: [] });
    created.subject = (first as unknown as { subjects: { id: string }[] }).subjects[0]!.id;

    // Run again with small differences: the same subjects are recognised, a new one is added.
    const again = await run<{ added: number; skipped: { name: string; existing: string }[] }>(tools.addSubjects, {
      programId: program.id,
      subjects: [
        { term: 1, name: "Mathematics I" },
        { term: 1, name: "Logic Design", code: "bca 103" },
        { term: 3, name: "Data Structure and Algorithms", code: "BCA 201" },
      ],
      source,
      reason: `Again ${suffix}`,
    });
    expect(again.added).toBe(1);
    expect(again.skipped.map((row) => row.existing)).toEqual(["Mathematics-I", "Digital Logic"]);

    // The same name in another term is another subject (Mathematics II is not Mathematics I).
    const rows = await db
      .select({ term: schema.subjects.term, slug: schema.subjects.slug, code: schema.subjects.code })
      .from(schema.subjects)
      .where(drizzle.eq(schema.subjects.programId, program.id))
      .orderBy(schema.subjects.term, schema.subjects.slug);
    expect(rows).toEqual([
      { term: 1, slug: "digital-logic", code: "BCA 103" },
      { term: 1, slug: "mathematics-i", code: "BCA 104" },
      { term: 2, slug: "mathematics-ii", code: "BCA 154" },
      { term: 3, slug: "data-structure-and-algorithms", code: "BCA 201" },
    ]);

    await expect(
      run(tools.addSubjects, {
        programId: program.id,
        subjects: [{ term: 9, name: "Too far" }],
        source,
        reason: `Out of range ${suffix}`,
      }),
    ).rejects.toThrow("term from 1 to 8");

    // Each addition is logged with its source.
    const edits = await db
      .select({
        target: schema.catalogEdits.target,
        changes: schema.catalogEdits.changes,
        reason: schema.catalogEdits.reason,
      })
      .from(schema.catalogEdits)
      .where(drizzle.like(schema.catalogEdits.reason, `%${suffix}%`));
    expect(edits.filter((edit) => edit.target === "subject")).toHaveLength(4);
    expect(edits.find((edit) => edit.target === "program")?.changes).toMatchObject({
      name: { from: null, to: "Bachelor of Computer Applications" },
      terms: { from: null, to: "8 semesters" },
    });
    expect(edits.every((edit) => edit.reason.endsWith(`(source: ${source})`))).toBe(true);
    expect(catalogChanges - before).toBe(4);

    const catalog = await run<{ universities: { id: string; programs: { subjectsPerTerm: object }[] }[] }>(
      tools.listCatalog,
      {},
    );
    const listed = catalog.universities.find((uni) => uni.id === university.id);
    expect(listed?.programs[0]?.subjectsPerTerm).toEqual({ "Semester 1": 2, "Semester 2": 1, "Semester 3": 1 });
  });

  test("adds a class's streams and subjects in them", async () => {
    const { db, schema, tools } = await load();
    const taken = new Set(
      (await db.select({ grade: schema.schoolClasses.grade }).from(schema.schoolClasses)).map((r) => r.grade),
    );
    const grade = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].find((g) => !taken.has(g));
    if (!grade) return; // Every grade is taken in this database: nothing to test with.
    const [schoolClass] = await db
      .insert(schema.schoolClasses)
      .values({ slug: `class-${suffix}`, name: `Class ${suffix}`, grade })
      .returning({ id: schema.schoolClasses.id });
    created.classId = schoolClass!.id;

    const science = await run<{ slug: string }>(tools.createStream, {
      classId: created.classId,
      name: "Science",
      source,
      reason: `A stream ${suffix}`,
    });
    expect(science.slug).toBe("science");

    const result = await run<{ added: number; subjects: { id: string }[] }>(tools.addSubjects, {
      classId: created.classId,
      subjects: [{ name: "Physics", code: "1011", streams: ["science"] }, { name: "English" }],
      source,
      reason: `Class subjects ${suffix}`,
    });
    expect(result.added).toBe(2);
    const memberships = await db.select().from(schema.subjectStreams);
    expect(memberships.filter((row) => row.classId === created.classId)).toHaveLength(1);

    await expect(
      run(tools.addSubjects, {
        classId: created.classId,
        subjects: [{ name: "Accounts", streams: ["management"] }],
        source,
        reason: `Unknown stream ${suffix}`,
      }),
    ).rejects.toThrow("No such stream in this class: management");
  });

  test("adds an official PDF as a published paper, and refuses other sites and repeats", async () => {
    const { db, schema, tools, drizzle } = await load();
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(new TextEncoder().encode("%PDF-1.4 test"))) as unknown as typeof fetch;
    try {
      const args = {
        subjectId: created.subject,
        kind: "question_paper",
        years: { from: 2024, to: 2024 },
        examLabel: "Fall",
        pdfUrl: "https://exam.pu.edu.np/files/bca-maths-2024.pdf",
        source: "https://exam.pu.edu.np/question-papers",
        reason: `An official paper ${suffix}`,
      };
      const paper = await run<{ id: string; slug: string; published: boolean }>(tools.addPaper, args);
      expect(paper.published).toBe(true);
      expect(stored).toEqual(["bca-maths-2024.pdf"]);
      const [row] = await db
        .select({ status: schema.resources.status, year: schema.resources.year, examLabel: schema.resources.examLabel })
        .from(schema.resources)
        .where(drizzle.eq(schema.resources.id, paper.id));
      expect(row).toEqual({ status: "published", year: 2024, examLabel: "Fall" });
      const files = await db
        .select()
        .from(schema.resourceFiles)
        .where(drizzle.eq(schema.resourceFiles.resourceId, paper.id));
      expect(files).toHaveLength(1);

      await expect(run(tools.addPaper, args)).rejects.toThrow("already has");
      await expect(
        run(tools.addPaper, { ...args, examLabel: "Spring", pdfUrl: "https://www.collegenote.net/maths.pdf" }),
      ).rejects.toThrow("must be on an official site");
      await expect(
        run(tools.addPaper, { ...args, examLabel: "Spring", source: "https://notes.example.com/list" }),
      ).rejects.toThrow("must be on an official site");
      expect(stored).toHaveLength(1);
      expect(deleted).toEqual([]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

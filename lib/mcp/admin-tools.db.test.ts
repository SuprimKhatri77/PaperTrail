import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";

// Edits refresh the public cache and ping IndexNow, which need a Next request; here they are only counted.
let catalogChanges = 0;
void mock.module("./catalog-changed", () => ({ catalogChanged: () => catalogChanges++ }));

/*
 * Runs against a real database (CI, or locally with
 * `bun test --env-file=.env.local`). Skipped when the env is not loaded.
 * The tools write through the shared connection, so the test makes its own
 * university, subjects and papers and deletes them afterwards.
 */
const hasDb = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);

describe.skipIf(!hasDb)("admin MCP tools (database)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const ids = {
    university: "",
    program: "",
    subject: "",
    otherSubject: "",
    paper2023: "",
    paper2024to2025: "",
    note: "",
    syllabus: "",
    otherPaper: "",
    paper2023Copy: "",
    annualProgram: "",
    annualSubject: "",
    publishSubject: "",
  };

  async function load() {
    const { db } = await import("@/lib/db");
    const schema = await import("@/lib/db/schema");
    const tools = await import("./admin-tools");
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

  beforeAll(async () => {
    const { db, schema } = await load();
    const [university] = await db
      .insert(schema.universities)
      .values({ slug: `mcp-${suffix}`, name: `Mcptest University ${suffix}`, shortName: `MCP${suffix}` })
      .returning({ id: schema.universities.id });
    ids.university = university!.id;
    const [program] = await db
      .insert(schema.programs)
      .values({
        universityId: ids.university,
        slug: "bca",
        name: "Bachelor of Computer Application",
        shortName: "BCA",
        level: "bachelor",
        termSystem: "semester",
        termCount: 8,
      })
      .returning({ id: schema.programs.id });
    ids.program = program!.id;
    const [subject, other] = await db
      .insert(schema.subjects)
      .values([
        { programId: ids.program, term: 3, slug: "digital-logic", name: "Digital Logic" },
        { programId: ids.program, term: 3, slug: "other", name: "Other Subject" },
      ])
      .returning({ id: schema.subjects.id });
    ids.subject = subject!.id;
    ids.otherSubject = other!.id;
    const resource = (values: Partial<typeof schema.resources.$inferInsert>) =>
      db
        .insert(schema.resources)
        .values({
          subjectId: ids.subject,
          kind: "question_paper",
          slug: crypto.randomUUID(),
          title: "Paper",
          ...values,
        })
        .returning({ id: schema.resources.id })
        .then(([row]) => row!.id);
    ids.paper2023 = await resource({ year: 2023, title: "2023 paper", status: "published", publishedAt: new Date() });
    ids.paper2024to2025 = await resource({ year: 2025, yearFrom: 2024, title: "2024–2025 papers" });
    // The 2023 exam scanned a second time, into its own PDF.
    ids.paper2023Copy = await resource({ year: 2023, title: "2023 paper (another scan)" });
    ids.note = await resource({ kind: "note", title: "Unit 1 notes" });
    ids.syllabus = await resource({ kind: "syllabus", title: "Syllabus" });
    ids.otherPaper = await resource({ subjectId: ids.otherSubject, year: 2023, title: "Other 2023" });
    await db.insert(schema.resourceFiles).values({
      resourceId: ids.paper2023,
      kind: "pdf",
      storageKey: `mcp-test-${suffix}`,
      url: `https://example.com/${suffix}.pdf`,
      name: "2023.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1000,
      pageCount: 2,
    });
  });

  afterAll(async () => {
    if (!ids.university) return;
    const { db, schema, drizzle } = await load();
    const { eq, inArray } = drizzle;
    const subjectIds = [ids.subject, ids.otherSubject, ids.annualSubject, ids.publishSubject].filter(Boolean);
    const resourceIds = Object.values(ids).filter(Boolean);
    await db.delete(schema.catalogEdits).where(inArray(schema.catalogEdits.targetId, resourceIds));
    await db.delete(schema.subjectQuestions).where(inArray(schema.subjectQuestions.subjectId, subjectIds));
    await db.delete(schema.resources).where(inArray(schema.resources.subjectId, subjectIds));
    await db.delete(schema.subjects).where(inArray(schema.subjects.id, subjectIds));
    await db.delete(schema.programs).where(eq(schema.programs.universityId, ids.university));
    await db.delete(schema.universities).where(eq(schema.universities.id, ids.university));
  });

  test("list_subjects finds a subject by words from its university, program and name", async () => {
    const { tools } = await load();
    const rows = (await run(tools.listSubjects, { query: `mcp${suffix} bca digital` })) as unknown as {
      id: string;
      place: string;
      papers: number;
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: ids.subject, place: `MCP${suffix} · BCA · Semester 3`, papers: 3 });
    expect(await run<unknown[]>(tools.listSubjects, { query: `mcp${suffix} nothing-like-this` })).toEqual([]);
    // Annual programs count years, not semesters.
    const { db, schema } = await load();
    const [annual] = await db
      .insert(schema.programs)
      .values({
        universityId: ids.university,
        slug: "bbs",
        name: "Bachelor of Business Studies",
        shortName: "BBS",
        level: "bachelor",
        termSystem: "annual",
        termCount: 4,
      })
      .returning({ id: schema.programs.id });
    ids.annualProgram = annual!.id;
    const [english] = await db
      .insert(schema.subjects)
      .values({ programId: ids.annualProgram, term: 2, slug: "english", name: "Business English" })
      .returning({ id: schema.subjects.id });
    ids.annualSubject = english!.id;
    expect(await run<unknown[]>(tools.listSubjects, { query: `mcp${suffix} bbs english` })).toMatchObject([
      { id: ids.annualSubject, place: `MCP${suffix} · BBS · Year 2`, papers: 0 },
    ]);
    // LIKE wildcards are matched literally.
    expect(await run<unknown[]>(tools.listSubjects, { query: `mcp${suffix} %` })).toEqual([]);
  });

  test("paper text: saved for papers and syllabi, replaced on a second save, refused for notes", async () => {
    const { tools } = await load();
    const text = "## 2023 Fall\n1. Convert 101101 to decimal. (5)";
    await expect(run(tools.getPaperText, { resourceId: ids.paper2023 })).rejects.toThrow("No text is saved");
    expect(await run(tools.savePaperText, { resourceId: ids.paper2023, text })).toMatchObject({ saved: true });
    expect(await run(tools.getPaperText, { resourceId: ids.paper2023 })).toMatchObject({
      text,
      readBy: "Claude (MCP)",
    });
    await run(tools.savePaperText, { resourceId: ids.paper2023, text: `${text}\n2. Draw a half adder. (5)` });
    expect(await run(tools.getPaperText, { resourceId: ids.paper2023 })).toMatchObject({
      text: expect.stringContaining("half adder"),
    });
    await run(tools.savePaperText, { resourceId: ids.syllabus, text: "Unit 1: Number systems, Unit 2: Gates" });
    await expect(run(tools.savePaperText, { resourceId: ids.note, text: "x".repeat(30) })).rejects.toThrow("note");
    await expect(run(tools.getPaperText, { resourceId: crypto.randomUUID() })).rejects.toThrow("No paper");
  });

  test("save_draft_questions checks every source against the subject's papers and years", async () => {
    const { tools } = await load();
    const save = (kind: string, questions: unknown[]) =>
      run(tools.saveDraftQuestions, { subjectId: ids.subject, kind, questions });
    const asked = (resourceId: string, year: number, session = "Fall") => ({ resourceId, year, session });
    await expect(save("repeated", [{ text: "Explain a flip-flop." }])).rejects.toThrow("needs askedIn");
    await expect(
      save("practice", [{ text: "Explain a flip-flop.", askedIn: [asked(ids.paper2023, 2023)] }]),
    ).rejects.toThrow("leave askedIn empty");
    await expect(
      save("repeated", [{ text: "Explain a flip-flop.", askedIn: [asked(ids.otherPaper, 2023)] }]),
    ).rejects.toThrow("not one of this subject's question papers");
    await expect(
      save("repeated", [{ text: "Explain a flip-flop.", askedIn: [asked(ids.note, 2023)] }]),
    ).rejects.toThrow("not one of this subject's question papers");
    await expect(
      save("repeated", [{ text: "Explain a flip-flop.", askedIn: [asked(ids.paper2024to2025, 2023)] }]),
    ).rejects.toThrow("recorded as 2024–2025, not 2023");
    await expect(
      save("repeated", [
        { text: "Explain a flip-flop.", askedIn: [asked(ids.paper2023, 2023), asked(ids.paper2023Copy, 2023, "fall")] },
      ]),
    ).rejects.toThrow("the 2023 fall exam is listed twice");
    await expect(
      run(tools.saveDraftQuestions, { subjectId: crypto.randomUUID(), kind: "practice", questions: [] }),
    ).rejects.toThrow("No subject");
  });

  test("drafts are replaced on each save; published questions are kept and listed", async () => {
    const { db, schema, tools, drizzle } = await load();
    const first = await run(tools.saveDraftQuestions, {
      subjectId: ids.subject,
      kind: "repeated",
      questions: [
        {
          text: "Simplify a Boolean expression with a K-map.",
          topic: "Unit 3: Boolean algebra",
          marks: 10,
          askedIn: [
            { resourceId: ids.paper2023, year: 2023, session: "Fall", label: "4" },
            { resourceId: ids.paper2024to2025, year: 2024, session: "Spring", label: "3(b)" },
            // One PDF, one year, two sittings.
            { resourceId: ids.paper2024to2025, year: 2025, session: "Spring" },
            { resourceId: ids.paper2024to2025, year: 2025, session: "Fall" },
          ],
        },
        {
          text: "Design a full adder.",
          askedIn: [
            { resourceId: ids.paper2023, year: 2023, session: "Fall" },
            { resourceId: ids.paper2024to2025, year: 2025, session: "Fall" },
          ],
        },
      ],
    });
    expect(first).toMatchObject({ savedDrafts: 2, publishedKept: 0 });

    // The admin publishes the K-map question.
    const { and, eq } = drizzle;
    await db
      .update(schema.subjectQuestions)
      .set({ status: "published", publishedAt: new Date() })
      .where(
        and(
          eq(schema.subjectQuestions.subjectId, ids.subject),
          eq(schema.subjectQuestions.text, "Simplify a Boolean expression with a K-map."),
        ),
      );

    const second = await run(tools.saveDraftQuestions, {
      subjectId: ids.subject,
      kind: "repeated",
      questions: [
        { text: "Explain a JK flip-flop.", askedIn: [{ resourceId: ids.paper2023, year: 2023, session: "Fall" }] },
      ],
    });
    expect(second).toMatchObject({ savedDrafts: 1, publishedKept: 1 });
    await run(tools.saveDraftQuestions, {
      subjectId: ids.subject,
      kind: "practice",
      questions: [{ text: "What is a multiplexer? Draw a 4-to-1 multiplexer.", topic: "Unit 5" }],
    });

    const subject = (await run(tools.getSubject, { subjectId: ids.subject })) as {
      place: string;
      questionPapers: { id: string; years: unknown; published: boolean; textSaved: boolean; files: unknown[] }[];
      syllabus: { id: string }[];
      questions: {
        kind: string;
        status: string;
        text: string;
        askedIn: { resourceId: string; year: number; session: string; label: string | null }[];
      }[];
    };
    expect(subject.place).toBe(`MCP${suffix} · BCA · Semester 3`);
    expect(subject.questionPapers.map((paper) => paper.id)).toEqual([
      ids.paper2024to2025,
      ids.paper2023,
      ids.paper2023Copy,
    ]);
    expect(subject.questionPapers[0]).toMatchObject({ years: { from: 2024, to: 2025 }, published: false });
    expect(subject.questionPapers[1]).toMatchObject({
      years: { from: 2023, to: 2023 },
      published: true,
      textSaved: true,
      files: [{ url: `https://example.com/${suffix}.pdf`, kind: "pdf", mimeType: "application/pdf", pageCount: 2 }],
    });
    expect(subject.syllabus.map((each) => each.id)).toEqual([ids.syllabus]);
    expect(subject.questions.map(({ kind, status, text }) => [kind, status, text])).toEqual([
      ["repeated", "published", "Simplify a Boolean expression with a K-map."],
      ["repeated", "draft", "Explain a JK flip-flop."],
      ["practice", "draft", "What is a multiplexer? Draw a 4-to-1 multiplexer."],
    ]);
    expect(subject.questions[0]!.askedIn).toEqual([
      { resourceId: ids.paper2023, year: 2023, session: "Fall", label: "4" },
      { resourceId: ids.paper2024to2025, year: 2024, session: "Spring", label: "3(b)" },
      { resourceId: ids.paper2024to2025, year: 2025, session: "Fall", label: null },
      { resourceId: ids.paper2024to2025, year: 2025, session: "Spring", label: null },
    ]);

    // An empty list clears the drafts of that kind only.
    expect(
      await run(tools.saveDraftQuestions, { subjectId: ids.subject, kind: "repeated", questions: [] }),
    ).toMatchObject({ savedDrafts: 0, publishedKept: 1 });
    const after = (await run(tools.getSubject, { subjectId: ids.subject })) as typeof subject;
    expect(after.questions.map(({ kind, status }) => `${kind}:${status}`)).toEqual([
      "repeated:published",
      "practice:draft",
    ]);
  });

  test("update_paper fixes a paper's years and title, keeps its address, and logs the change", async () => {
    const { db, schema, tools, drizzle } = await load();
    const edits = await import("./edit-tools");
    const { eq } = drizzle;
    const [before] = await db
      .select({ slug: schema.resources.slug })
      .from(schema.resources)
      .where(eq(schema.resources.id, ids.paper2024to2025));
    const changesBefore = catalogChanges;

    const result = await run(edits.updatePaper, {
      resourceId: ids.paper2024to2025,
      years: { from: 2023, to: 2025 },
      title: "Digital Logic 2023–2025",
      examLabel: "Fall and Spring",
      reason: "The PDF holds the 2023 Fall to 2025 Spring exams",
    });
    expect(result).toMatchObject({
      updated: true,
      changes: {
        yearFrom: { from: 2024, to: 2023 },
        title: { from: "2024–2025 papers", to: "Digital Logic 2023–2025" },
        examLabel: { from: null, to: "Fall and Spring" },
      },
    });
    // The newest year was already 2025: not a change.
    expect(result.changes).not.toHaveProperty("year");
    expect(catalogChanges).toBe(changesBefore + 1);
    const [after] = await db.select().from(schema.resources).where(eq(schema.resources.id, ids.paper2024to2025));
    expect(after).toMatchObject({ year: 2025, yearFrom: 2023, title: "Digital Logic 2023–2025", slug: before!.slug });

    // Now the 2023 exam in that PDF can be cited.
    expect(
      await run(tools.saveDraftQuestions, {
        subjectId: ids.subject,
        kind: "repeated",
        questions: [
          {
            text: "Convert a number between binary, octal and hexadecimal.",
            askedIn: [
              { resourceId: ids.paper2024to2025, year: 2023, session: "Spring" },
              { resourceId: ids.paper2023, year: 2023, session: "Fall" },
            ],
          },
        ],
      }),
    ).toMatchObject({ savedDrafts: 1 });

    // One year on its own clears the range.
    await run(edits.updatePaper, {
      resourceId: ids.paper2024to2025,
      years: { from: 2025, to: 2025 },
      reason: "Checking that a single year clears the range",
    });
    const [single] = await db
      .select({ year: schema.resources.year, yearFrom: schema.resources.yearFrom })
      .from(schema.resources)
      .where(eq(schema.resources.id, ids.paper2024to2025));
    expect(single).toEqual({ year: 2025, yearFrom: null });

    const log = await run<{ targetId: string; reason: string; madeBy: string; changes: unknown }[]>(
      edits.listCatalogEdits,
      { targetId: ids.paper2024to2025 },
    );
    expect(log.map((edit) => edit.reason)).toEqual([
      "Checking that a single year clears the range",
      "The PDF holds the 2023 Fall to 2025 Spring exams",
    ]);
    expect(log[1]).toMatchObject({ madeBy: "Claude (MCP)", changes: { yearFrom: { from: 2024, to: 2023 } } });
  });

  test("update_paper refuses fields of another kind, the future, and edits that change nothing", async () => {
    const edits = await import("./edit-tools");
    const reason = "A reason for the test";
    await expect(run(edits.updatePaper, { resourceId: ids.paper2023, year: 2022, reason })).rejects.toThrow("`years`");
    await expect(
      run(edits.updatePaper, { resourceId: ids.note, years: { from: 2022, to: 2023 }, reason }),
    ).rejects.toThrow("only question papers");
    await expect(
      run(edits.updatePaper, { resourceId: ids.paper2023, years: { from: 2023, to: 2099 }, reason }),
    ).rejects.toThrow("in the future");
    await expect(run(edits.updatePaper, { resourceId: ids.paper2023, title: "2023 paper", reason })).rejects.toThrow(
      "Nothing to change",
    );
    expect(() => edits.updatePaper.input.parse({ resourceId: ids.paper2023, title: "x", reason: "no" })).toThrow();
    expect(() =>
      edits.updatePaper.input.parse({ resourceId: ids.paper2023, years: { from: 2024, to: 2023 }, reason }),
    ).toThrow();
  });

  test("update_subject fixes a code, clears a description, and logs both", async () => {
    const { db, schema, drizzle } = await load();
    const edits = await import("./edit-tools");
    const { eq } = drizzle;
    await db.update(schema.subjects).set({ description: "Old text" }).where(eq(schema.subjects.id, ids.subject));
    expect(
      await run(edits.updateSubject, {
        subjectId: ids.subject,
        code: "CMP 214",
        description: null,
        reason: "The syllabus prints CMP 214",
      }),
    ).toMatchObject({ changes: { code: { from: null, to: "CMP 214" }, description: { from: "Old text", to: null } } });
    const [subject] = await db
      .select({ code: schema.subjects.code, description: schema.subjects.description, slug: schema.subjects.slug })
      .from(schema.subjects)
      .where(eq(schema.subjects.id, ids.subject));
    expect(subject).toEqual({ code: "CMP 214", description: null, slug: "digital-logic" });
    await expect(
      run(edits.updateSubject, { subjectId: crypto.randomUUID(), code: "X", reason: "A reason for the test" }),
    ).rejects.toThrow("No subject");
  });

  test("update_subject changes a slug, logs it and leaves a redirect; refuses a taken or invalid one", async () => {
    const { db, schema, drizzle } = await load();
    const edits = await import("./edit-tools");
    const { and, eq } = drizzle;
    const reason = "The slug names another subject";
    await expect(run(edits.updateSubject, { subjectId: ids.subject, slug: "Not A Slug", reason })).rejects.toThrow(
      "can't be an address",
    );
    await expect(run(edits.updateSubject, { subjectId: ids.subject, slug: "other", reason })).rejects.toThrow(
      '"Other Subject" in this term already has the address "other"',
    );

    const before = catalogChanges;
    expect(await run(edits.updateSubject, { subjectId: ids.subject, slug: "digital-logic-design", reason })).toEqual({
      updated: true,
      subjectId: ids.subject,
      changes: { slug: { from: "digital-logic", to: "digital-logic-design" } },
    });
    expect(catalogChanges).toBe(before + 1);
    const slugOf = async () =>
      (
        await db.select({ slug: schema.subjects.slug }).from(schema.subjects).where(eq(schema.subjects.id, ids.subject))
      )[0]!.slug;
    const redirectsOf = () =>
      db
        .select({ slug: schema.subjectSlugRedirects.slug })
        .from(schema.subjectSlugRedirects)
        .where(eq(schema.subjectSlugRedirects.subjectId, ids.subject));
    expect(await slugOf()).toBe("digital-logic-design");
    expect(await redirectsOf()).toEqual([{ slug: "digital-logic" }]);
    const logged = await db
      .select({ changes: schema.catalogEdits.changes })
      .from(schema.catalogEdits)
      .where(and(eq(schema.catalogEdits.targetId, ids.subject), eq(schema.catalogEdits.reason, reason)));
    expect(logged).toEqual([{ changes: { slug: { from: "digital-logic", to: "digital-logic-design" } } }]);

    // The same slug again is nothing to change.
    await expect(
      run(edits.updateSubject, { subjectId: ids.subject, slug: "digital-logic-design", reason }),
    ).rejects.toThrow("Nothing to change");

    // Back to the old slug: it is the subject's own again, and the one it leaves redirects instead.
    await run(edits.updateSubject, { subjectId: ids.subject, slug: "digital-logic", reason: "Put the slug back" });
    expect(await slugOf()).toBe("digital-logic");
    expect(await redirectsOf()).toEqual([{ slug: "digital-logic-design" }]);
  });

  test("publish_questions publishes by kind or by id, only this subject's, and logs the counts", async () => {
    const { db, schema, drizzle } = await load();
    const edits = await import("./edit-tools");
    const { and, eq } = drizzle;
    const [subject] = await db
      .insert(schema.subjects)
      .values({ programId: ids.program, term: 4, slug: "publish-test", name: "Publish Test" })
      .returning({ id: schema.subjects.id });
    ids.publishSubject = subject!.id;
    const [a, b, c] = await db
      .insert(schema.subjectQuestions)
      .values(
        ["First practice question", "Second practice question", "A repeated one"].map((text, position) => ({
          subjectId: ids.publishSubject,
          kind: position < 2 ? ("practice" as const) : ("repeated" as const),
          text,
          position,
        })),
      )
      .returning({ id: schema.subjectQuestions.id });
    const statusOf = async (id: string) =>
      (
        await db
          .select({ status: schema.subjectQuestions.status, publishedAt: schema.subjectQuestions.publishedAt })
          .from(schema.subjectQuestions)
          .where(eq(schema.subjectQuestions.id, id))
      )[0]!;
    const before = catalogChanges;

    expect(
      await run(edits.publishQuestions, {
        subjectId: ids.publishSubject,
        status: "published",
        kind: "practice",
        reason: "The admin asked to publish the practice questions",
      }),
    ).toMatchObject({ changed: 2, published: 2 });
    expect((await statusOf(a!.id)).status).toBe("published");
    expect((await statusOf(a!.id)).publishedAt).toBeInstanceOf(Date);
    // Another kind is untouched.
    expect((await statusOf(c!.id)).status).toBe("draft");
    expect(catalogChanges).toBe(before + 1);

    const [edit] = await db
      .select()
      .from(schema.catalogEdits)
      .where(and(eq(schema.catalogEdits.target, "subject"), eq(schema.catalogEdits.targetId, ids.publishSubject)));
    expect(edit).toMatchObject({ changes: { publishedQuestions: { from: 0, to: 2 } }, madeBy: "Claude (MCP)" });

    await expect(
      run(edits.publishQuestions, {
        subjectId: ids.publishSubject,
        status: "published",
        kind: "practice",
        reason: "Publishing them a second time",
      }),
    ).rejects.toThrow("Nothing to change");
    // A question of another subject is refused, and nothing changes.
    await expect(
      run(edits.publishQuestions, {
        subjectId: ids.otherSubject,
        status: "draft",
        questionIds: [b!.id],
        reason: "Not this subject's question",
      }),
    ).rejects.toThrow("Not questions of this subject");
    expect((await statusOf(b!.id)).status).toBe("published");
    await expect(
      run(edits.publishQuestions, { subjectId: ids.publishSubject, status: "draft", reason: "Neither ids nor kind" }),
    ).rejects.toThrow("Give questionIds");

    expect(
      await run(edits.publishQuestions, {
        subjectId: ids.publishSubject,
        status: "draft",
        questionIds: [b!.id],
        reason: "The admin wants this one hidden again",
      }),
    ).toMatchObject({ changed: 1, published: 1 });
    expect(await statusOf(b!.id)).toEqual({ status: "draft", publishedAt: null });
  });

  test("hide_paper takes a published paper back to drafts, keeps it, and logs it", async () => {
    const { db, schema, drizzle } = await load();
    const edits = await import("./edit-tools");
    const { eq } = drizzle;
    const [copy] = await db
      .insert(schema.resources)
      .values({
        subjectId: ids.subject,
        kind: "question_paper",
        slug: crypto.randomUUID(),
        title: "Duplicate scan",
        year: 2023,
        status: "published",
        publishedAt: new Date(),
      })
      .returning({ id: schema.resources.id });
    expect(
      await run(edits.hidePaper, { resourceId: copy!.id, reason: "The same 2023 exam is in the other PDF" }),
    ).toMatchObject({ hidden: true, title: "Duplicate scan" });
    const [row] = await db
      .select({ status: schema.resources.status, publishedAt: schema.resources.publishedAt })
      .from(schema.resources)
      .where(eq(schema.resources.id, copy!.id));
    expect(row).toEqual({ status: "draft", publishedAt: null });
    const [edit] = await db.select().from(schema.catalogEdits).where(eq(schema.catalogEdits.targetId, copy!.id));
    expect(edit).toMatchObject({ target: "resource", changes: { status: { from: "published", to: "draft" } } });
    await db.delete(schema.catalogEdits).where(eq(schema.catalogEdits.targetId, copy!.id));

    await expect(run(edits.hidePaper, { resourceId: copy!.id, reason: "Hiding it twice" })).rejects.toThrow(
      "already a draft",
    );
    await expect(
      run(edits.hidePaper, { resourceId: crypto.randomUUID(), reason: "A paper that is not there" }),
    ).rejects.toThrow("No paper");
  });
});

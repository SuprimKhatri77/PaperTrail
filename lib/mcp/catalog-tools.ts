import "server-only";

import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { claimAddress, resourceColumns } from "@/lib/admin/resource-columns";
import { claimSubjectAddress } from "@/lib/admin/subject-address";
import { joiningPosition } from "@/lib/catalog/resource-order";
import { programInput, slugInput, universityInput } from "@/lib/catalog/schemas";
import { slugify } from "@/lib/catalog/slug";
import { termLabel } from "@/lib/catalog/terms";
import { db } from "@/lib/db";
import {
  catalogEdits,
  classStreams,
  programs,
  resourceFiles,
  resources,
  schoolClasses,
  subjects,
  subjectStreams,
  universities,
  type CatalogEditChanges,
} from "@/lib/db/schema";
import { fileLater } from "@/lib/storage/file-later";
import { deleteStoredFiles, storeFile } from "@/lib/storage/server";
import { catalogChanged } from "./catalog-changed";
import { assertOfficial, fetchOfficialPdf, officialDomains } from "./official-sources";
import { defineTool, ToolError } from "./protocol";

/*
 * Growing the catalog by the admin's agent: universities, programs, a
 * program's subjects, a class's streams and subjects, each from an official
 * source (the university's or NEB's own site). Only adds: nothing here
 * renames, moves or deletes, and a subject that already exists is skipped,
 * not changed. add_paper stores an official PDF (a past paper or a
 * syllabus) and publishes it at once, as the admin decided. Every addition
 * is logged in catalog_edits with its source, so the admin sees it on the
 * Agent edits page.
 */

const madeBy = "Claude (MCP)";

const source = z
  .url({ protocol: /^https?$/ })
  .describe(
    "The official page or PDF that shows it (the university's, its faculty's or exam office's, NEB's or CDC's own " +
      "site), never a student or coaching site",
  );
const reason = z
  .string()
  .trim()
  .min(5)
  .max(500)
  .describe('Why, in a sentence the admin will read: "TU FoHSS\'s 2025 BCA curriculum, semester 1"');

/** The log line for something new: each field it was created with, from nothing. */
function created(fields: Record<string, unknown>): CatalogEditChanges {
  const changes: CatalogEditChanges = {};
  for (const [field, to] of Object.entries(fields)) {
    if (to !== null && to !== undefined && to !== "") changes[field] = { from: null, to };
  }
  return changes;
}

function logReason(text: string, url: string) {
  return `${text} (source: ${url})`;
}

/** The slug given, or one made from the text; a name with nothing slug-like in it needs one given. */
function slugOf(given: string | undefined, ...from: (string | null | undefined)[]) {
  const slug = given ?? slugify(from.find((text) => text && slugify(text)) ?? "");
  if (!slug) throw new ToolError(`Give a slug for "${from.find(Boolean)}": nothing in it makes one.`);
  return slug;
}

/** Same words, case, spaces and punctuation aside: "Mathematics-I" matches "Mathematics I". */
function sameName(a: string, b: string) {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return plain(a) === plain(b);
}

export const listCatalog = defineTool({
  name: "list_catalog",
  title: "List universities, programs and classes",
  description:
    "Lists what the site already has: each university with its programs (level, semesters or years, subjects per " +
    "term) and each school class with its streams and subject count. Check here before adding anything, so " +
    "nothing is added twice.",
  input: z.object({}),
  annotations: { readOnlyHint: true },
  async run() {
    const [unis, progs, termCounts, classes, streams, classCounts] = await Promise.all([
      db
        .select({
          id: universities.id,
          slug: universities.slug,
          name: universities.name,
          shortName: universities.shortName,
        })
        .from(universities)
        .orderBy(asc(universities.name)),
      db
        .select({
          id: programs.id,
          universityId: programs.universityId,
          slug: programs.slug,
          name: programs.name,
          shortName: programs.shortName,
          level: programs.level,
          termSystem: programs.termSystem,
          termCount: programs.termCount,
        })
        .from(programs)
        .orderBy(asc(programs.name)),
      db
        .select({ programId: subjects.programId, term: subjects.term, subjects: count() })
        .from(subjects)
        .where(sql`${subjects.programId} is not null`)
        .groupBy(subjects.programId, subjects.term),
      db
        .select({
          id: schoolClasses.id,
          slug: schoolClasses.slug,
          name: schoolClasses.name,
          grade: schoolClasses.grade,
        })
        .from(schoolClasses)
        .orderBy(asc(schoolClasses.grade)),
      db
        .select({
          id: classStreams.id,
          classId: classStreams.classId,
          slug: classStreams.slug,
          name: classStreams.name,
        })
        .from(classStreams)
        .orderBy(asc(classStreams.position)),
      db
        .select({ classId: subjects.classId, subjects: count() })
        .from(subjects)
        .where(sql`${subjects.classId} is not null`)
        .groupBy(subjects.classId),
    ]);
    return {
      universities: unis.map((uni) => ({
        ...uni,
        programs: progs
          .filter((program) => program.universityId === uni.id)
          .map((program) => ({
            id: program.id,
            slug: program.slug,
            name: program.name,
            shortName: program.shortName,
            level: program.level,
            termSystem: program.termSystem,
            termCount: program.termCount,
            subjectsPerTerm: Object.fromEntries(
              termCounts
                .filter((row) => row.programId === program.id && row.term !== null)
                .sort((a, b) => a.term! - b.term!)
                .map((row) => [termLabel(program.termSystem, row.term!), row.subjects]),
            ),
          })),
      })),
      classes: classes.map((schoolClass) => ({
        ...schoolClass,
        streams: streams
          .filter((s) => s.classId === schoolClass.id)
          .map((stream) => ({ id: stream.id, slug: stream.slug, name: stream.name })),
        subjects: classCounts.find((row) => row.classId === schoolClass.id)?.subjects ?? 0,
      })),
    };
  },
});

export const createUniversity = defineTool({
  name: "create_university",
  title: "Add a university",
  description:
    "Adds a university the site doesn't have yet (list_catalog first). The slug is its address, e.g. " +
    '"tribhuvan-university" for /u/tribhuvan-university; it is made from the name when left out. Live at once, ' +
    "logged with your source.",
  input: universityInput.extend({ slug: slugInput.optional(), source, reason }),
  async run({ source: url, reason: why, ...input }) {
    const slug = slugOf(input.slug, input.name);
    const [taken] = await db.select({ id: universities.id }).from(universities).where(eq(universities.slug, slug));
    if (taken) throw new ToolError(`A university already has the address "${slug}" (id ${taken.id}).`);
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(universities)
        .values({ ...input, slug })
        .returning({ id: universities.id });
      await tx.insert(catalogEdits).values({
        target: "university",
        targetId: row.id,
        changes: created({ name: input.name, shortName: input.shortName, slug }),
        reason: logReason(why, url),
        madeBy,
      });
      return row.id;
    });
    catalogChanged();
    return { id, slug };
  },
});

export const createProgram = defineTool({
  name: "create_program",
  title: "Add a program",
  description:
    "Adds a program to a university (list_catalog first), e.g. BCA: level, semester or annual, and how many terms. " +
    'The slug is its address under the university, e.g. "bca"; it is made from the short name (or the name) when ' +
    "left out. Add its subjects with add_subjects. Live at once, logged with your source.",
  input: programInput.extend({ slug: slugInput.optional(), source, reason }),
  async run({ source: url, reason: why, ...input }) {
    const [university] = await db
      .select({ id: universities.id })
      .from(universities)
      .where(eq(universities.id, input.universityId));
    if (!university) throw new ToolError(`No university ${input.universityId}. Use list_catalog for the ids.`);
    const slug = slugOf(input.slug, input.shortName, input.name);
    const [taken] = await db
      .select({ id: programs.id, name: programs.name })
      .from(programs)
      .where(and(eq(programs.universityId, input.universityId), eq(programs.slug, slug)));
    if (taken) throw new ToolError(`This university already has "${taken.name}" at "${slug}" (id ${taken.id}).`);
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(programs)
        .values({ ...input, slug })
        .returning({ id: programs.id });
      await tx.insert(catalogEdits).values({
        target: "program",
        targetId: row.id,
        changes: created({
          name: input.name,
          shortName: input.shortName,
          slug,
          level: input.level,
          terms: `${input.termCount} ${input.termSystem === "annual" ? "years" : "semesters"}`,
        }),
        reason: logReason(why, url),
        madeBy,
      });
      return row.id;
    });
    catalogChanged();
    return { id, slug };
  },
});

const subjectEntry = z.object({
  name: z.string().trim().min(1).max(160).describe("As the official course structure prints it"),
  code: z.string().trim().min(1).max(32).optional().describe('The course code, e.g. "BCA 101"'),
  slug: slugInput.optional().describe("Made from the name when left out"),
  description: z.string().trim().min(1).max(2000).optional(),
});

export const addSubjects = defineTool({
  name: "add_subjects",
  title: "Add subjects to a program or class",
  description:
    "Adds subjects from an official course structure, many at once: to a program's terms (give programId and each " +
    "subject's term) or to a school class (give classId, and streams by slug if the subject belongs to some, " +
    "none meaning every stream). A subject that is already there (same name, code or slug in that term or class) " +
    "is skipped and listed, never changed, so running it again is safe. Electives go in only when the structure " +
    "names them and places them in a term. Live at once, each logged with your source.",
  input: z
    .object({
      programId: z.uuid().optional(),
      classId: z.uuid().optional(),
      subjects: z
        .array(
          subjectEntry.extend({
            term: z.number().int().min(1).max(12).optional().describe("Semester or year number; programs only"),
            streams: z.array(slugInput).max(10).optional().describe("Stream slugs; classes only"),
          }),
        )
        .min(1)
        .max(120),
      source,
      reason,
    })
    .refine((input) => Boolean(input.programId) !== Boolean(input.classId), {
      message: "Give programId or classId, not both",
    }),
  async run({ programId, classId, subjects: entries, source: url, reason: why }) {
    const result = await db.transaction(async (tx) => {
      const added: { id: string; name: string; term?: number }[] = [];
      const skipped: { name: string; term?: number; existing: string }[] = [];

      if (programId) {
        const [program] = await tx
          .select({ termSystem: programs.termSystem, termCount: programs.termCount })
          .from(programs)
          .where(eq(programs.id, programId));
        if (!program) throw new ToolError(`No program ${programId}. Use list_catalog for the ids.`);
        const outOfRange = entries.filter((entry) => !entry.term || entry.term > program.termCount);
        if (outOfRange.length) {
          throw new ToolError(
            `Each subject needs a term from 1 to ${program.termCount}: ${outOfRange.map((e) => e.name).join(", ")}.`,
          );
        }
        if (entries.some((entry) => entry.streams?.length)) throw new ToolError("Streams are for class subjects.");
        const existing = await tx
          .select({ name: subjects.name, code: subjects.code, slug: subjects.slug, term: subjects.term })
          .from(subjects)
          .where(eq(subjects.programId, programId));
        for (const entry of entries) {
          const slug = slugOf(entry.slug, entry.name);
          const inTerm = existing.filter((row) => row.term === entry.term);
          const match = inTerm.find(
            (row) =>
              row.slug === slug ||
              sameName(row.name, entry.name) ||
              (entry.code && row.code && sameName(row.code, entry.code)),
          );
          if (match) {
            skipped.push({ name: entry.name, term: entry.term, existing: match.name });
            continue;
          }
          const [row] = await tx
            .insert(subjects)
            .values({
              programId,
              term: entry.term!,
              name: entry.name,
              code: entry.code ?? null,
              slug,
              description: entry.description ?? null,
            })
            .returning({ id: subjects.id });
          await claimSubjectAddress(tx, { programId, classId: null }, slug);
          existing.push({ name: entry.name, code: entry.code ?? null, slug, term: entry.term! });
          added.push({ id: row.id, name: entry.name, term: entry.term });
          await tx.insert(catalogEdits).values({
            target: "subject",
            targetId: row.id,
            changes: created({
              name: entry.name,
              code: entry.code,
              term: termLabel(program.termSystem, entry.term!),
            }),
            reason: logReason(why, url),
            madeBy,
          });
        }
        return { added, skipped };
      }

      const [schoolClass] = await tx
        .select({ id: schoolClasses.id })
        .from(schoolClasses)
        .where(eq(schoolClasses.id, classId!));
      if (!schoolClass) throw new ToolError(`No class ${classId}. Use list_catalog for the ids.`);
      if (entries.some((entry) => entry.term)) throw new ToolError("Terms are for program subjects.");
      const streams = await tx
        .select({ id: classStreams.id, slug: classStreams.slug })
        .from(classStreams)
        .where(eq(classStreams.classId, classId!));
      const unknown = [...new Set(entries.flatMap((e) => e.streams ?? []))].filter(
        (slug) => !streams.some((s) => s.slug === slug),
      );
      if (unknown.length) throw new ToolError(`No such stream in this class: ${unknown.join(", ")}.`);
      const existing = await tx
        .select({ name: subjects.name, code: subjects.code, slug: subjects.slug })
        .from(subjects)
        .where(eq(subjects.classId, classId!));
      for (const entry of entries) {
        const slug = slugOf(entry.slug, entry.name);
        const match = existing.find(
          (row) =>
            row.slug === slug ||
            sameName(row.name, entry.name) ||
            (entry.code && row.code && sameName(row.code, entry.code)),
        );
        if (match) {
          skipped.push({ name: entry.name, existing: match.name });
          continue;
        }
        const [row] = await tx
          .insert(subjects)
          .values({
            classId: classId!,
            name: entry.name,
            code: entry.code ?? null,
            slug,
            description: entry.description ?? null,
          })
          .returning({ id: subjects.id });
        await claimSubjectAddress(tx, { programId: null, classId: classId! }, slug);
        const streamIds = (entry.streams ?? []).map((s) => streams.find((stream) => stream.slug === s)!.id);
        if (streamIds.length) {
          await tx
            .insert(subjectStreams)
            .values(streamIds.map((streamId) => ({ subjectId: row.id, streamId, classId: classId! })));
        }
        existing.push({ name: entry.name, code: entry.code ?? null, slug });
        added.push({ id: row.id, name: entry.name });
        await tx.insert(catalogEdits).values({
          target: "subject",
          targetId: row.id,
          changes: created({ name: entry.name, code: entry.code, streams: entry.streams?.join(", ") }),
          reason: logReason(why, url),
          madeBy,
        });
      }
      return { added, skipped };
    });
    if (result.added.length) catalogChanged();
    return { added: result.added.length, skipped: result.skipped, subjects: result.added };
  },
});

export const createStream = defineTool({
  name: "create_stream",
  title: "Add a stream to a class",
  description:
    "Adds a stream to a school class (e.g. Science to Class 11), only when the official curriculum names it as " +
    "one. It goes last on the class page. Live at once, logged with your source.",
  input: z.object({
    classId: z.uuid(),
    name: z.string().trim().min(1).max(60),
    slug: slugInput.optional(),
    source,
    reason,
  }),
  async run({ classId, name, source: url, reason: why, ...input }) {
    const slug = slugOf(input.slug, name);
    const [schoolClass] = await db
      .select({ id: schoolClasses.id })
      .from(schoolClasses)
      .where(eq(schoolClasses.id, classId));
    if (!schoolClass) throw new ToolError(`No class ${classId}. Use list_catalog for the ids.`);
    const [taken] = await db
      .select({ id: classStreams.id })
      .from(classStreams)
      .where(and(eq(classStreams.classId, classId), eq(classStreams.slug, slug)));
    if (taken) throw new ToolError(`This class already has a stream at "${slug}" (id ${taken.id}).`);
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(classStreams)
        .values({
          classId,
          name,
          slug,
          position: sql`(select coalesce(max(${classStreams.position}), -1) + 1 from ${classStreams} where ${classStreams.classId} = ${classId})`,
        })
        .returning({ id: classStreams.id });
      await tx.insert(catalogEdits).values({
        target: "stream",
        targetId: row.id,
        changes: created({ name, slug }),
        reason: logReason(why, url),
        madeBy,
      });
      return row.id;
    });
    catalogChanged();
    return { id, slug };
  },
});

const year = z
  .number()
  .int()
  .min(1950)
  .max(new Date().getFullYear() + 1);

export const addPaper = defineTool({
  name: "add_paper",
  title: "Add an official past paper or syllabus",
  description:
    "Stores a past question paper or a syllabus PDF from an official site and publishes it on the subject's page " +
    `at once. Both the PDF's link and the page that lists it must be on an official site (${officialDomains.join(", ")}); ` +
    "nothing from student or coaching sites. Give the exam's years as printed (a PDF with several years: from and " +
    'to) and its session as the exam label ("Fall", "Spring", "Back"). It is refused when the subject already has ' +
    "a paper for the same years and label. Logged with your source.",
  input: z.object({
    subjectId: z.uuid(),
    kind: z.enum(["question_paper", "syllabus"]),
    years: z
      .object({ from: year, to: year })
      .refine((range) => range.from <= range.to, { message: "from must not be after to" })
      .optional()
      .describe("Required for a question paper; a syllabus may give the year it took effect"),
    examLabel: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().min(1).max(200).optional().describe("Made from the years and label when left out"),
    pdfUrl: z.url({ protocol: /^https?$/ }).describe("The PDF's own link"),
    source: source.describe("The official page that lists the PDF"),
    reason,
  }),
  async run({ subjectId, kind, years, examLabel, title, pdfUrl, source: url, reason: why }) {
    assertOfficial(url, "The source page");
    assertOfficial(pdfUrl, "The PDF");
    if (kind === "question_paper" && !years) throw new ToolError("A question paper needs its years.");
    const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
    if (!subject) throw new ToolError(`No subject ${subjectId}. Use list_subjects for the ids.`);

    const fields = {
      subjectId,
      kind,
      year: years?.to ?? null,
      yearFrom: years && years.from < years.to ? years.from : null,
      examLabel: kind === "question_paper" ? (examLabel ?? null) : null,
      title: title ?? null,
      description: null,
      status: "published" as const,
    };
    const [same] = await db
      .select({ id: resources.id, title: resources.title })
      .from(resources)
      .where(
        and(
          eq(resources.subjectId, subjectId),
          eq(resources.kind, kind),
          fields.year === null ? sql`${resources.year} is null` : eq(resources.year, fields.year),
          fields.yearFrom === null ? sql`${resources.yearFrom} is null` : eq(resources.yearFrom, fields.yearFrom),
          fields.examLabel === null ? sql`${resources.examLabel} is null` : eq(resources.examLabel, fields.examLabel),
        ),
      );
    if (same) throw new ToolError(`The subject already has "${same.title}" (id ${same.id}) for these years.`);

    const bytes = await fetchOfficialPdf(pdfUrl);
    const name = decodeURIComponent(new URL(pdfUrl).pathname.split("/").pop() || "paper.pdf");
    const stored = await storeFile(
      new File([bytes], name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`, { type: "application/pdf" }),
    );

    try {
      const columns = await resourceColumns(fields as Parameters<typeof resourceColumns>[0]);
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(resources)
          .values({
            ...columns,
            subjectId,
            position: await joiningPosition(tx, subjectId, columns.kind, columns),
            status: "published",
            publishedAt: new Date(),
          })
          .returning({ id: resources.id });
        await claimAddress(tx, { subjectId, slug: columns.slug });
        await tx.insert(resourceFiles).values({
          resourceId: row.id,
          position: 0,
          kind: "pdf",
          storageKey: stored.key,
          url: stored.url,
          name: stored.name,
          mimeType: "application/pdf",
          sizeBytes: stored.size,
        });
        await tx.insert(catalogEdits).values({
          target: "resource",
          targetId: row.id,
          changes: created({ title: columns.title, year: columns.year, yearFrom: columns.yearFrom, pdf: pdfUrl }),
          reason: logReason(why, url),
          madeBy,
        });
        return row.id;
      });
      catalogChanged();
      fileLater(id);
      return { id, title: columns.title, slug: columns.slug, published: true };
    } catch (error) {
      // Nothing points at the stored file now: take it back out of storage.
      await deleteStoredFiles([stored]);
      throw error;
    }
  },
});

export const catalogTools = [listCatalog, createUniversity, createProgram, addSubjects, createStream, addPaper];

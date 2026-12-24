import { z } from "zod";

import { SLUG_PATTERN } from "./slug";

/*
 * Input validation for catalog writes. The database enforces the same
 * rules with constraints; these give readable errors before a write.
 */

const trimmed = (max: number) => z.string().trim().min(1, "Required").max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullish();

export const slugInput = z
  .string()
  .trim()
  .min(1, "Required")
  .max(80)
  .regex(SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens");

export const universityInput = z.object({
  name: trimmed(160),
  slug: slugInput,
  shortName: optionalText(32),
  location: optionalText(120),
  website: z
    .union([z.url({ protocol: /^https?$/ }), z.literal("")])
    .transform((value) => (value === "" ? null : value))
    .nullish(),
  description: optionalText(2000),
});

export const programInput = z.object({
  universityId: z.uuid(),
  name: trimmed(160),
  slug: slugInput,
  shortName: optionalText(32),
  level: z.enum(["diploma", "bachelor", "master", "mphil", "phd"]),
  termSystem: z.enum(["semester", "annual"]),
  termCount: z.coerce.number().int().min(1).max(12),
  description: optionalText(2000),
});

export const schoolClassInput = z.object({
  name: trimmed(80),
  slug: slugInput,
  grade: z.coerce.number().int().min(1).max(12),
  description: optionalText(2000),
});

const subjectFields = {
  name: trimmed(160),
  slug: slugInput,
  code: optionalText(32),
  description: optionalText(2000),
};

export const subjectInput = z.discriminatedUnion("parent", [
  z.object({
    parent: z.literal("program"),
    programId: z.uuid(),
    term: z.coerce.number().int().min(1).max(12),
    ...subjectFields,
  }),
  z.object({
    parent: z.literal("class"),
    classId: z.uuid(),
    /** The class streams it belongs to; empty means common to all of them. Left out on an edit: unchanged. */
    streamIds: z
      .array(z.uuid())
      .max(30)
      .transform((ids) => [...new Set(ids)])
      .optional(),
    ...subjectFields,
  }),
]);

export const classStreamInput = z.object({
  classId: z.uuid(),
  name: trimmed(60),
  slug: slugInput,
});

const currentYear = new Date().getFullYear();

const resourceFields = {
  subjectId: z.uuid(),
  title: optionalText(200),
  description: optionalText(2000),
  status: z.enum(["draft", "published"]).default("draft"),
};

export const resourceInput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("question_paper"),
      /** The newest year, when the PDF holds papers from several. */
      year: z.coerce
        .number({ error: "Type a year like 2024, or a range like 2022-2024" })
        .int()
        .min(1950)
        .max(currentYear + 1),
      /** The oldest year of a range ("2022" in 2022-2024), or none. */
      yearFrom: z.coerce.number().int().nullish(),
      examLabel: optionalText(80),
      ...resourceFields,
    })
    // On the year: the form types both years in that one field.
    .refine((paper) => paper.yearFrom == null || (paper.yearFrom >= 1950 && paper.yearFrom < paper.year), {
      path: ["year"],
      message: "A range starts in 1950 or later, before its last year",
    }),
  z.object({
    kind: z.literal("note"),
    year: z.coerce
      .number()
      .int()
      .min(1950)
      .max(currentYear + 1)
      .nullish(),
    unitNumber: z.coerce.number().int().min(1).max(99).nullish(),
    unitTitle: optionalText(160),
    ...resourceFields,
  }),
  z.object({
    kind: z.literal("syllabus"),
    /** The year it took effect, when known. */
    year: z.coerce
      .number()
      .int()
      .min(1950)
      .max(currentYear + 1)
      .nullish(),
    ...resourceFields,
  }),
]);

/** Upload limits shared by the uploader UI and the server. */
export const uploadLimits = {
  pdfMaxBytes: 32 * 1024 * 1024,
  imageMaxBytes: 8 * 1024 * 1024,
  maxImagesPerResource: 30,
  pdfMimeTypes: ["application/pdf"],
  imageMimeTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;

export type UniversityInput = z.infer<typeof universityInput>;
export type ProgramInput = z.infer<typeof programInput>;
export type SchoolClassInput = z.infer<typeof schoolClassInput>;
export type SubjectInput = z.infer<typeof subjectInput>;
export type ClassStreamInput = z.infer<typeof classStreamInput>;
export type ResourceInput = z.infer<typeof resourceInput>;

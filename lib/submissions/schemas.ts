import { z } from "zod";

import { uploadLimits } from "@/lib/catalog/upload-limits";

/*
 * What a student sends with a paper or notes. Checked again by the database
 * (see lib/db/schema/submissions.ts); these give readable errors first.
 */

/** Empty or spaces only become null. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() === "" ? null : value), schema.nullish());

// No angle brackets or control characters: it's a name, and it is shown in the admin.
const NAME_PATTERN = /^[^<>\p{Cc}]*$/u;

const pixels = z.number().int().min(1).max(50_000);

export const submissionInput = z
  .object({
    subjectId: z.uuid(),
    kind: z.enum(["question_paper", "note"]),
    year: z
      .number({ error: "Type a year like 2024" })
      .int("Type a year like 2024")
      .min(1950, "Type a year like 2024")
      // Nepali exams print Bikram Sambat years (2081), about 57 years ahead: the same range as the database's check.
      .max(2200, "Type a year like 2024 or 2081")
      .nullish(),
    examLabel: optional(z.string().trim().max(80, "Keep it under 80 characters")),
    name: optional(
      z.string().trim().max(80, "Keep it under 80 characters").regex(NAME_PATTERN, "Just your name, no symbols"),
    ),
    email: optional(z.string().trim().max(254).pipe(z.email("That email doesn't look right"))),
    /** The honeypot: hidden from people, so anything in it came from a bot. */
    website: z.string().max(500).optional(),
    fileKeys: z
      .array(z.string().min(1).max(200))
      .min(1, "Add a PDF or at least one photo.")
      .max(uploadLimits.maxImagesPerResource),
    /** Pixel size of each image by storage key, measured in the browser; only reserves space while it loads. */
    imageSizes: z.record(z.string().max(200), z.object({ width: pixels, height: pixels })).optional(),
  })
  .superRefine((input, context) => {
    if (input.kind === "question_paper" && input.year == null) {
      context.addIssue({ code: "custom", path: ["year"], message: "Which year's exam is it? e.g. 2024" });
    }
  })
  // An exam label only means something on a question paper.
  .transform((input) => (input.kind === "note" ? { ...input, examLabel: null } : input));

export type SubmissionInput = z.input<typeof submissionInput>;

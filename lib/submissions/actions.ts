"use server";

import { eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";

import { ActionError, type ActionResult } from "@/lib/admin/action";
import { describeDbError } from "@/lib/admin/db-errors";
import { checkFileSet } from "@/lib/catalog/files";
import { db } from "@/lib/db";
import { subjects, submissionFiles, submissions, submissionUploads } from "@/lib/db/schema";
import { deleteStoredFiles } from "@/lib/storage/server";
import { consumeSubmission, tooManyMessage } from "./rate-limit";
import { type SubmissionInput, submissionInput } from "./schemas";

/**
 * A student sends in a paper or notes, no account needed: the files they
 * uploaded (see submissionFiles in lib/storage/file-router.ts) and what it
 * is go into the review queue. Nothing here is public until an admin
 * approves it, so there is no cache to expire.
 */
export async function sendSubmission(raw: SubmissionInput): Promise<ActionResult> {
  const parsed = submissionInput.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Check the highlighted fields.", fieldErrors };
  }
  const input = parsed.data;
  const keys = [...new Set(input.fileKeys)];

  // The honeypot: only a bot fills it in. It gets the same answer as a
  // person, so it can't tell, and its files are thrown away.
  if (input.website) {
    const dropped = await db
      .delete(submissionUploads)
      .where(inArray(submissionUploads.storageKey, keys))
      .returning({ key: submissionUploads.storageKey, url: submissionUploads.url });
    after(() => deleteStoredFiles(dropped));
    return { ok: true, data: null };
  }

  const limit = await consumeSubmission(await headers());
  if (!limit.allowed) return { ok: false, error: tooManyMessage(limit.retryAfter) };

  try {
    const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, input.subjectId));
    if (!subject) throw new ActionError("This subject isn't on the site anymore. Try another one.");

    await db.transaction(async (tx) => {
      // Claim the uploads: only files that reached storage and weren't sent yet.
      const claimed = await tx.delete(submissionUploads).where(inArray(submissionUploads.storageKey, keys)).returning();
      if (claimed.length !== keys.length) {
        // On fileKeys, so the form forgets these uploads and sends the files again.
        const message = "Some files didn't finish uploading, or expired. Send it again.";
        throw new ActionError(message, { fileKeys: message });
      }
      const ordered = keys.map((key) => claimed.find((file) => file.storageKey === key)!);
      const fileCheck = checkFileSet(ordered);
      if (!fileCheck.ok) throw new ActionError(fileCheck.error);

      const [row] = await tx
        .insert(submissions)
        .values({
          subjectId: input.subjectId,
          kind: input.kind,
          year: input.year ?? null,
          examLabel: input.examLabel ?? null,
          submitterName: input.name ?? null,
          submitterEmail: input.email ?? null,
        })
        .returning({ id: submissions.id });
      await tx.insert(submissionFiles).values(
        ordered.map((file, position) => ({
          submissionId: row.id,
          position,
          kind: fileCheck.kind,
          storageKey: file.storageKey,
          url: file.url,
          name: file.name,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          ...(fileCheck.kind === "image" ? input.imageSizes?.[file.storageKey] : undefined),
        })),
      );
    });
    return { ok: true, data: null };
  } catch (error) {
    if (error instanceof ActionError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    if (describeDbError(error)) {
      return { ok: false, error: "Something in the form isn't allowed. Check it and try again." };
    }
    // Not rethrown: Drizzle's error message lists the query's parameters,
    // which include the sender's name and email, and those stay out of logs.
    const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
    console.error("[submissions] Could not save a submission", { code: typeof code === "string" ? code : undefined });
    return { ok: false, error: "Something went wrong on our side, not yours. Try again in a moment." };
  }
}

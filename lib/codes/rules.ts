import "server-only";

import { and, count, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { accessCodeDevices, accessCodes } from "@/lib/db/schema";
import { env } from "@/lib/env";
import type { ProjectDoc } from "@/lib/project-docs/model";
import { hashCode, keyedHash, normalizeCode } from "./code";
import { keptShare, minKept, sampleOf, shingles } from "./fingerprint";

/*
 * What a code allows, checked on the server for every use (lib/db/schema/codes.ts says why):
 *
 *   - it exists, isn't cancelled, and is for this kind of document;
 *   - "prompt" (Write with AI) needs the ai_prompt tier;
 *   - at most `maxDevices` devices;
 *   - "download": under its download cap, the same project as its first download (the title, students and
 *     university, with one change allowed for typos), and enough of the first download's text still there.
 *
 * Everything is checked before anything is written, in one transaction with the code's row locked, so two
 * downloads at once can't both take the last one, and a refused attempt never uses up a device or a download.
 */

export const maxDevices = 2;
/** Changes to the title, students or university after the first download: one, for a typo. */
export const maxIdentityChanges = 1;

export type CodeUse = "check" | "prompt" | "download";

export type CodeRefusal =
  | "malformed"
  | "unknown"
  | "cancelled"
  | "wrongKind"
  | "needsAiPrompt"
  | "tooManyDevices"
  | "downloadsUsed"
  | "otherProject"
  | "otherText";

export type CodeResult =
  | {
      ok: true;
      codeId: string;
      tier: "manual" | "ai_prompt";
      downloadsLeft: number;
    }
  | { ok: false; reason: CodeRefusal };

/** The title, students (names and roll numbers, in any order) and university, as one comparable string. */
export function identityOf(doc: Pick<ProjectDoc, "details">) {
  const clean = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const students = doc.details.students
    .map((student) => `${clean(student.name)}#${clean(student.rollNo)}`)
    .filter((student) => student !== "#")
    .sort();
  return JSON.stringify([doc.details.university, clean(doc.details.title), students]);
}

/** `doc` is the draft being downloaded; a check or a prompt needs only its kind. */
/** Whether the cover has a title and a named student yet. */
export function identityComplete(doc: Pick<ProjectDoc, "details">) {
  return Boolean(doc.details.title.trim()) && doc.details.students.some((student) => student.name.trim());
}

export async function applyCode({
  code,
  deviceId,
  use,
  doc,
  now = new Date(),
}: {
  code: string;
  deviceId: string;
  use: CodeUse;
  doc: Pick<ProjectDoc, "kind"> | ProjectDoc;
  now?: Date;
}): Promise<CodeResult> {
  const raw = normalizeCode(code);
  if (!raw) return { ok: false, reason: "malformed" };
  const secret = env.BETTER_AUTH_SECRET;
  const deviceHash = keyedHash("access-device", deviceId, secret);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(accessCodes)
      .where(eq(accessCodes.codeHash, hashCode(raw, secret)))
      .for("update");
    if (!row) return { ok: false, reason: "unknown" } as const;
    if (row.status !== "active") return { ok: false, reason: "cancelled" } as const;
    if (row.documentKind !== doc.kind) return { ok: false, reason: "wrongKind" } as const;
    if (use === "prompt" && row.tier !== "ai_prompt") return { ok: false, reason: "needsAiPrompt" } as const;

    const [known] = await tx
      .select({ hash: accessCodeDevices.deviceHash })
      .from(accessCodeDevices)
      .where(and(eq(accessCodeDevices.codeId, row.id), eq(accessCodeDevices.deviceHash, deviceHash)));
    if (!known) {
      const [{ devices }] = await tx
        .select({ devices: count() })
        .from(accessCodeDevices)
        .where(eq(accessCodeDevices.codeId, row.id));
      if (devices >= maxDevices) return { ok: false, reason: "tooManyDevices" } as const;
    }

    let update: Partial<typeof accessCodes.$inferInsert> = {};
    if (use === "download") {
      if (!("sections" in doc)) throw new Error("A download needs the whole draft");
      if (row.downloads >= row.maxDownloads) return { ok: false, reason: "downloadsUsed" } as const;

      // The names are only tied once the cover has them: a download before then (trying the button out) mustn't
      // use up the one change. The text check below still holds in the meantime.
      let identityHash = row.identityHash;
      let identityChanges = row.identityChanges;
      if (identityComplete(doc)) {
        const hash = keyedHash("access-identity", identityOf(doc), secret);
        if (identityHash && identityHash !== hash) {
          if (identityChanges >= maxIdentityChanges) return { ok: false, reason: "otherProject" } as const;
          identityChanges++;
        }
        identityHash = hash;
      }

      const hashes = shingles(doc);
      let anchor = row.anchor;
      if (anchor) {
        if (keptShare(anchor, hashes) < minKept) return { ok: false, reason: "otherText" } as const;
      } else {
        anchor = sampleOf(hashes);
      }

      update = {
        identityHash,
        identityChanges,
        anchor,
        downloads: row.downloads + 1,
        firstUsedAt: row.firstUsedAt ?? now,
      };
    }

    // A "check" (the code dialog) only reads: the device is recorded by the first real use.
    if (use !== "check") {
      await tx
        .update(accessCodes)
        .set({ ...update, lastUsedAt: now })
        .where(eq(accessCodes.id, row.id));
      await tx
        .insert(accessCodeDevices)
        .values({ codeId: row.id, deviceHash, firstSeenAt: now, lastSeenAt: now })
        .onConflictDoUpdate({
          target: [accessCodeDevices.codeId, accessCodeDevices.deviceHash],
          set: { lastSeenAt: sql`excluded.last_seen_at` },
        });
    }

    return {
      ok: true,
      codeId: row.id,
      tier: row.tier,
      downloadsLeft: row.maxDownloads - (update.downloads ?? row.downloads),
    } as const;
  });
}

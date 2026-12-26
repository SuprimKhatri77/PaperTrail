import "server-only";

import { count, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { accessCodeDevices, accessCodes } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";
import { generateCode, hashCode, normalizeCode } from "./code";

/*
 * The admin's side of paid codes (app/admin/(panel)/codes). Callers check the admin session first (adminAction or
 * requireAdmin). A new code is shown once, when it's made: only its hash and last four characters are kept.
 */

export type NewCode = {
  documentKind: "proposal" | "report" | "internship";
  tier: "manual" | "ai_prompt";
  note: string;
  createdBy: string;
};

/** Makes a code and returns it formatted, for the admin to copy and send. Retries the (astronomically rare) clash. */
export async function createCode(input: NewCode) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateCode();
    const raw = normalizeCode(code)!;
    const [row] = await db
      .insert(accessCodes)
      .values({ ...input, codeHash: hashCode(raw, env.BETTER_AUTH_SECRET), codeTail: raw.slice(-4) })
      .onConflictDoNothing({ target: accessCodes.codeHash })
      .returning({ id: accessCodes.id });
    if (row) return { id: row.id, code };
  }
  throw new Error("Couldn't make a unique code");
}

export async function listCodes({ page }: { page: number }) {
  const devices = db
    .select({ codeId: accessCodeDevices.codeId, devices: count().as("devices") })
    .from(accessCodeDevices)
    .groupBy(accessCodeDevices.codeId)
    .as("devices");
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: accessCodes.id,
        codeTail: accessCodes.codeTail,
        documentKind: accessCodes.documentKind,
        tier: accessCodes.tier,
        status: accessCodes.status,
        note: accessCodes.note,
        createdBy: accessCodes.createdBy,
        createdAt: accessCodes.createdAt,
        firstUsedAt: accessCodes.firstUsedAt,
        lastUsedAt: accessCodes.lastUsedAt,
        downloads: accessCodes.downloads,
        maxDownloads: accessCodes.maxDownloads,
        identityChanges: accessCodes.identityChanges,
        /** Tied to a report (its names, or its text): "Reset project" can undo that. */
        tied: sql<boolean>`(${accessCodes.identityHash} is not null or ${accessCodes.anchor} is not null)`,
        devices: sql<number>`coalesce(${devices.devices}, 0)::int`,
      })
      .from(accessCodes)
      .leftJoin(devices, eq(devices.codeId, accessCodes.id))
      .orderBy(desc(accessCodes.createdAt), desc(accessCodes.id))
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db.select({ total: count() }).from(accessCodes),
  ]);
  return { rows, total: total?.total ?? 0 };
}

export type CodeRow = Awaited<ReturnType<typeof listCodes>>["rows"][number];

export async function setCodeStatus(id: string, status: "active" | "cancelled") {
  const [row] = await db
    .update(accessCodes)
    .set({ status })
    .where(eq(accessCodes.id, id))
    .returning({ id: accessCodes.id });
  return Boolean(row);
}

/**
 * Unties the code from the report it was first downloaded for: its names, its text sample and the one change it
 * allows. For "That code belongs to another project" when it's really theirs (the group grew, the report was
 * rewritten); the next download ties it again. Downloads used stay used.
 */
export async function resetCodeProject(id: string) {
  await db
    .update(accessCodes)
    .set({ identityHash: null, identityChanges: 0, anchor: null })
    .where(eq(accessCodes.id, id));
}

/** Lets the code be used on new devices again (a student's laptop died). */
export async function resetCodeDevices(id: string) {
  await db.delete(accessCodeDevices).where(eq(accessCodeDevices.codeId, id));
}

import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/*
 * Paid codes for the writer (no accounts). A student pays by eSewa or Khalti, an admin creates a code for one document
 * of one type and sends it, and the student enters it when they download that document. The code itself is never
 * stored: only a keyed hash (lib/codes/code.ts) and its last four characters, for the admin to tell codes apart.
 *
 * The first download ties the code to one project (lib/codes/rules.ts): a hash of its title, students and
 * university, and a sample of its text's fingerprints (never the text). Later downloads must match the first, so
 * reusing a code for another group's document takes far more work than buying one.
 */

export const codeDocumentKind = pgEnum("code_document_kind", ["proposal", "report", "internship"]);
/** manual: the writer's downloads; ai_prompt: those plus the "Write with AI" prompt. */
export const codeTier = pgEnum("code_tier", ["manual", "ai_prompt"]);
export const codeStatus = pgEnum("code_status", ["active", "cancelled"]);

export const accessCodes = pgTable(
  "access_codes",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Keyed hash of the code as normalized (lib/codes/code.ts). */
    codeHash: text().notNull().unique(),
    /** Its last four characters, shown in the admin. */
    codeTail: text().notNull(),
    documentKind: codeDocumentKind().notNull(),
    tier: codeTier().notNull(),
    status: codeStatus().notNull().default("active"),
    /** The admin's note, e.g. the eSewa or Khalti transaction id. No names or phone numbers. */
    note: text().notNull().default(""),
    /** Email of the admin who made it. */
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Set by the first successful download. */
    firstUsedAt: timestamp({ withTimezone: true }),
    lastUsedAt: timestamp({ withTimezone: true }),
    /** Keyed hash of the project's title, students and university, from the first download. */
    identityHash: text(),
    /** How many times the identity was changed after the first download (typo fixes). */
    identityChanges: integer().notNull().default(0),
    /**
     * A sample of the text's word-shingle hashes from the first download with enough text (lib/codes/fingerprint.ts).
     * Null until then.
     */
    anchor: integer().array(),
    downloads: integer().notNull().default(0),
    maxDownloads: integer().notNull().default(10),
  },
  (t) => [
    index("access_codes_created_at_idx").on(t.createdAt.desc()),
    check("access_codes_downloads_range", sql`${t.downloads} >= 0 and ${t.downloads} <= ${t.maxDownloads}`),
    check("access_codes_identity_changes_positive", sql`${t.identityChanges} >= 0`),
  ],
);

/** The devices a code was used on: a keyed hash of a random id the browser keeps. At most two per code. */
export const accessCodeDevices = pgTable(
  "access_code_devices",
  {
    codeId: uuid()
      .notNull()
      .references(() => accessCodes.id, { onDelete: "cascade" }),
    deviceHash: text().notNull(),
    firstSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.codeId, t.deviceHash] })],
);

export type AccessCode = typeof accessCodes.$inferSelect;

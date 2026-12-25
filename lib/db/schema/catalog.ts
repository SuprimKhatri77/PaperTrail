import { relations, sql } from "drizzle-orm";
import { user } from "./auth";
import {
  check,
  customType,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * Catalog hierarchy
 *
 *   University → Program → term (semester or year number) → Subject
 *   School class → Subject
 *   School class → Stream (Science, Management, …) ⇢ Subject, many to many;
 *     a class subject in no stream is common to all of the class's streams
 *
 *   Subject → Resource (question paper or note) → files (one PDF, or images as pages)
 *
 * Deletes are restricted along the hierarchy so removing a parent never
 * silently removes uploads (their stored files must be cleaned up first).
 */

export const programLevel = pgEnum("program_level", ["diploma", "bachelor", "master", "mphil", "phd"]);

export const termSystem = pgEnum("term_system", ["semester", "annual"]);

export const resourceKind = pgEnum("resource_kind", ["question_paper", "note", "syllabus"]);

export const resourceStatus = pgEnum("resource_status", ["draft", "published"]);

export const fileKind = pgEnum("file_kind", ["pdf", "image"]);

/**
 * Search vectors are generated columns ('simple' dictionary: no stemming, so
 * course codes and non-English names match as typed). Search combines them
 * across subject → program → university / class at query time; see
 * lib/catalog/search.ts.
 */
const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

function searchVector(expression: string) {
  return tsvector()
    .notNull()
    .generatedAlwaysAs(sql.raw(`to_tsvector('simple'::regconfig, ${expression})`));
}

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const universities = pgTable("universities", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  shortName: text(),
  location: text(),
  website: text(),
  description: text(),
  search: searchVector(`coalesce(name, '') || ' ' || coalesce(short_name, '')`),
  ...timestamps,
});

export const programs = pgTable(
  "programs",
  {
    id: uuid().primaryKey().defaultRandom(),
    universityId: uuid()
      .notNull()
      .references(() => universities.id, { onDelete: "restrict" }),
    slug: text().notNull(),
    name: text().notNull(),
    shortName: text(),
    level: programLevel().notNull(),
    termSystem: termSystem().notNull(),
    termCount: smallint().notNull(),
    description: text(),
    // Includes the term word so "sem 3" or "year 2" matches.
    search: searchVector(
      `coalesce(name, '') || ' ' || coalesce(short_name, '') || ' ' || ` +
        `case term_system when 'annual' then 'year' else 'semester' end`,
    ),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("programs_university_slug_key").on(t.universityId, t.slug),
    check("programs_term_count_range", sql`${t.termCount} between 1 and 12`),
  ],
);

export const schoolClasses = pgTable(
  "school_classes",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    grade: smallint().notNull().unique(),
    description: text(),
    search: searchVector(`coalesce(name, '') || ' class ' || grade::text`),
    ...timestamps,
  },
  (t) => [check("school_classes_grade_range", sql`${t.grade} between 1 and 12`)],
);

/**
 * A class's streams (classes 11 and 12: Science, Management, …). The slug is
 * the class page's ?stream= filter; subject URLs don't include it.
 */
export const classStreams = pgTable(
  "class_streams",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Deleting a class needs its subjects gone first; its streams go with it.
    classId: uuid()
      .notNull()
      .references(() => schoolClasses.id, { onDelete: "cascade" }),
    slug: text().notNull(),
    name: text().notNull(),
    /** Order on the class page, lowest first; set by the admin's arrows. */
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("class_streams_class_slug_key").on(t.classId, t.slug),
    // Target of subject_streams' (stream, class) foreign key.
    unique("class_streams_id_class_key").on(t.id, t.classId),
  ],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull(),
    name: text().notNull(),
    code: text(),
    description: text(),
    programId: uuid().references(() => programs.id, { onDelete: "restrict" }),
    /** Semester or year number within the program (1-based). */
    term: smallint(),
    classId: uuid().references(() => schoolClasses.id, {
      onDelete: "restrict",
    }),
    search: searchVector(`coalesce(name, '') || ' ' || coalesce(code, '') || ' ' || coalesce(term::text, '')`),
    ...timestamps,
  },
  (t) => [
    // A subject sits either in a program term or in a school class, never both.
    check(
      "subjects_single_parent",
      sql`(${t.programId} is not null and ${t.term} is not null and ${t.classId} is null)
        or (${t.classId} is not null and ${t.programId} is null and ${t.term} is null)`,
    ),
    check("subjects_term_positive", sql`${t.term} is null or ${t.term} >= 1`),
    uniqueIndex("subjects_program_term_slug_key")
      .on(t.programId, t.term, t.slug)
      .where(sql`${t.programId} is not null`),
    uniqueIndex("subjects_class_slug_key")
      .on(t.classId, t.slug)
      .where(sql`${t.classId} is not null`),
    // Target of subject_streams' (subject, class) foreign key.
    unique("subjects_id_class_key").on(t.id, t.classId),
    // The /papers explorer's `%word%` search (pg_trgm).
    index("subjects_name_trgm_idx").using("gin", t.name.op("gin_trgm_ops")),
    index("subjects_code_trgm_idx").using("gin", t.code.op("gin_trgm_ops")),
  ],
);

/**
 * Old page addresses of subjects: when a subject's slug (or term) changes, its
 * old URL redirects (308) to the new one, and so do its papers' URLs under it.
 * An old slug is looked up within the subject's program (any term, so a URL
 * with the old term works too) or its class; the parent itself never changes.
 * A subject that later takes the old slug there wins, and its row here is
 * removed.
 */
export const subjectSlugRedirects = pgTable(
  "subject_slug_redirects",
  {
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    slug: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.subjectId, t.slug] }), index("subject_slug_redirects_slug_idx").on(t.slug)],
);

/**
 * Which streams a class subject belongs to. Both foreign keys carry the class,
 * so a subject can only join streams of its own class.
 */
export const subjectStreams = pgTable(
  "subject_streams",
  {
    subjectId: uuid().notNull(),
    streamId: uuid().notNull(),
    classId: uuid().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.subjectId, t.streamId] }),
    foreignKey({
      name: "subject_streams_subject_fk",
      columns: [t.subjectId, t.classId],
      foreignColumns: [subjects.id, subjects.classId],
    }).onDelete("cascade"),
    foreignKey({
      name: "subject_streams_stream_fk",
      columns: [t.streamId, t.classId],
      foreignColumns: [classStreams.id, classStreams.classId],
    }).onDelete("cascade"),
    index("subject_streams_stream_idx").on(t.streamId),
  ],
);

export const resources = pgTable(
  "resources",
  {
    id: uuid().primaryKey().defaultRandom(),
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    kind: resourceKind().notNull(),
    slug: text().notNull(),
    title: text().notNull(),
    description: text(),
    /**
     * Exam year for question papers (the newest, when the PDF holds several);
     * optional for notes and syllabi (the year it took effect).
     */
    year: smallint(),
    /** Question papers only: the oldest year, when one PDF holds papers from several (2022 in "2022–2024"). */
    yearFrom: smallint(),
    /** e.g. "Fall regular", "Spring back", "Model question". */
    examLabel: text(),
    /** Notes only: unit number, or null for a whole-subject note. */
    unitNumber: smallint(),
    unitTitle: text(),
    status: resourceStatus().notNull().default("draft"),
    publishedAt: timestamp({ withTimezone: true }),
    viewCount: integer().notNull().default(0),
    downloadCount: integer().notNull().default(0),
    /**
     * Place on the subject's page among resources of the same kind, lowest
     * first; set by dragging in the admin. Gaps and ties are fine (ties fall
     * back to the default order: unit, newest year, title).
     */
    position: integer().notNull().default(0),
    search: searchVector(
      `coalesce(title, '') || ' ' || coalesce(exam_label, '') || ' ' || ` +
        `coalesce(unit_title, '') || ' ' || coalesce(year::text, '') || ' ' || ` +
        // Names only the values that existed before 'syllabus': a value added by
        // ALTER TYPE can't be used in the same transaction (the migrator runs
        // pending migrations in one).
        `case kind when 'note' then 'notes' when 'question_paper' then 'question paper' else 'syllabus' end`,
    ),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("resources_subject_slug_key").on(t.subjectId, t.slug),
    index("resources_subject_kind_status_idx").on(t.subjectId, t.kind, t.status),
    // Nulls first, as a plain `order by ... desc` sorts them: Postgres won't
    // use a NULLS LAST index for it, even on a column that's never null.
    index("resources_published_recent_idx")
      .on(t.publishedAt.desc().nullsFirst())
      .where(sql`${t.status} = 'published'`),
    // "Most viewed" / "Most downloaded" and the explorer's sorts by them.
    index("resources_published_views_idx")
      .on(t.viewCount.desc().nullsFirst(), t.publishedAt.desc().nullsFirst())
      .where(sql`${t.status} = 'published'`),
    index("resources_published_downloads_idx")
      .on(t.downloadCount.desc().nullsFirst(), t.publishedAt.desc().nullsFirst())
      .where(sql`${t.status} = 'published'`),
    // The /papers explorer's `%word%` search (pg_trgm).
    index("resources_title_trgm_idx").using("gin", t.title.op("gin_trgm_ops")),
    index("resources_exam_label_trgm_idx").using("gin", t.examLabel.op("gin_trgm_ops")),
    check("resources_paper_has_year", sql`${t.kind} <> 'question_paper' or ${t.year} is not null`),
    check(
      "resources_units_only_on_notes",
      sql`${t.kind} = 'note' or (${t.unitNumber} is null and ${t.unitTitle} is null)`,
    ),
    check("resources_year_range", sql`${t.year} is null or ${t.year} between 1950 and 2200`),
    check(
      "resources_year_from_valid",
      sql`${t.yearFrom} is null or (${t.kind} = 'question_paper' and ${t.yearFrom} >= 1950 and ${t.yearFrom} < ${t.year})`,
    ),
    check("resources_unit_positive", sql`${t.unitNumber} is null or ${t.unitNumber} >= 1`),
    check("resources_published_has_date", sql`${t.status} = 'draft' or ${t.publishedAt} is not null`),
  ],
);

/**
 * Old page addresses of papers and notes: when the admin changes a paper's
 * address or moves it to another subject, its old URL redirects (308) to the
 * new one, so shared links and search results keep working. A paper that
 * later takes the old address itself wins, and its row here is removed.
 */
export const resourceSlugRedirects = pgTable(
  "resource_slug_redirects",
  {
    /** The subject the old address was under. */
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    slug: text().notNull(),
    resourceId: uuid()
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.subjectId, t.slug] }),
    index("resource_slug_redirects_resource_idx").on(t.resourceId),
  ],
);

export const resourceFiles = pgTable(
  "resource_files",
  {
    id: uuid().primaryKey().defaultRandom(),
    resourceId: uuid()
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    /** Page order for images; 0 for a single PDF. */
    position: smallint().notNull().default(0),
    kind: fileKind().notNull(),
    /** Storage key (UploadThing file key). */
    storageKey: text().notNull().unique(),
    url: text().notNull(),
    name: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    width: integer(),
    height: integer(),
    pageCount: smallint(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("resource_files_resource_position_key").on(t.resourceId, t.position),
    check("resource_files_size_positive", sql`${t.sizeBytes} > 0`),
  ],
);

export const universitiesRelations = relations(universities, ({ many }) => ({
  programs: many(programs),
}));

export const programsRelations = relations(programs, ({ one, many }) => ({
  university: one(universities, {
    fields: [programs.universityId],
    references: [universities.id],
  }),
  subjects: many(subjects),
}));

export const schoolClassesRelations = relations(schoolClasses, ({ many }) => ({
  subjects: many(subjects),
  streams: many(classStreams),
}));

export const classStreamsRelations = relations(classStreams, ({ one, many }) => ({
  schoolClass: one(schoolClasses, {
    fields: [classStreams.classId],
    references: [schoolClasses.id],
  }),
  subjects: many(subjectStreams),
}));

export const subjectStreamsRelations = relations(subjectStreams, ({ one }) => ({
  subject: one(subjects, {
    fields: [subjectStreams.subjectId],
    references: [subjects.id],
  }),
  stream: one(classStreams, {
    fields: [subjectStreams.streamId],
    references: [classStreams.id],
  }),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  program: one(programs, {
    fields: [subjects.programId],
    references: [programs.id],
  }),
  schoolClass: one(schoolClasses, {
    fields: [subjects.classId],
    references: [schoolClasses.id],
  }),
  resources: many(resources),
  streams: many(subjectStreams),
}));

export const resourcesRelations = relations(resources, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [resources.subjectId],
    references: [subjects.id],
  }),
  files: many(resourceFiles),
}));

export const resourceFilesRelations = relations(resourceFiles, ({ one }) => ({
  resource: one(resources, {
    fields: [resourceFiles.resourceId],
    references: [resources.id],
  }),
}));

export type University = typeof universities.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type SchoolClass = typeof schoolClasses.$inferSelect;
export type ClassStream = typeof classStreams.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type ResourceFile = typeof resourceFiles.$inferSelect;
export type ProgramLevel = (typeof programLevel.enumValues)[number];
export type TermSystem = (typeof termSystem.enumValues)[number];
export type ResourceKind = (typeof resourceKind.enumValues)[number];

/**
 * Files uploaded to storage that are not attached to a resource yet.
 * Written by the UploadThing completion callback (server side), so a
 * resource can only be created from keys an admin really uploaded.
 */
export const pendingUploads = pgTable(
  "pending_uploads",
  {
    storageKey: text().primaryKey(),
    url: text().notNull(),
    name: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    uploadedBy: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pending_uploads_uploaded_by_idx").on(t.uploadedBy, t.createdAt)],
);

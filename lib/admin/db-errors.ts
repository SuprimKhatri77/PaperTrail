/**
 * Turns Postgres constraint errors (possibly wrapped by Drizzle) into
 * messages an admin can act on. Unknown errors return null and are rethrown.
 */
type PgLike = { code?: string; constraint_name?: string; constraint?: string };

export type DbErrorMessage = { error: string; field?: string };

function findPgError(error: unknown): PgLike | null {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as PgLike & { cause?: unknown };
    if (typeof candidate.code === "string" && /^\d{2}[0-9A-Z]{3}$/.test(candidate.code)) {
      return candidate;
    }
    current = candidate.cause;
  }
  return null;
}

const uniqueMessages: Record<string, DbErrorMessage> = {
  universities_slug_unique: { field: "slug", error: "Another university already uses this URL name." },
  programs_university_slug_key: { field: "slug", error: "This university already has a program with this URL name." },
  school_classes_slug_unique: { field: "slug", error: "Another class already uses this URL name." },
  school_classes_grade_unique: { field: "grade", error: "This grade already has a class." },
  subjects_program_term_slug_key: { field: "slug", error: "This term already has a subject with this URL name." },
  subjects_class_slug_key: { field: "slug", error: "This class already has a subject with this URL name." },
  class_streams_class_slug_key: { field: "slug", error: "This class already has a stream with this URL name." },
  resources_subject_slug_key: { field: "title", error: "This subject already has a paper or note with this name." },
};

const restrictMessages: Record<string, string> = {
  programs_university_id_universities_id_fk: "Delete or move this university's programs first.",
  subjects_program_id_programs_id_fk: "Delete or move this program's subjects first.",
  subjects_class_id_school_classes_id_fk: "Delete or move this class's subjects first.",
  resources_subject_id_subjects_id_fk: "Delete this subject's papers and notes first.",
  submissions_subject_id_subjects_id_fk:
    "Approve or reject the papers and notes students sent in for this subject first.",
};

export function describeDbError(error: unknown): DbErrorMessage | null {
  const pg = findPgError(error);
  if (!pg) return null;
  const constraint = pg.constraint_name ?? pg.constraint ?? "";

  switch (pg.code) {
    case "23505":
      return uniqueMessages[constraint] ?? { error: "This would create a duplicate." };
    case "23503":
      return { error: restrictMessages[constraint] ?? "Other records still depend on this one." };
    case "23514":
      return { error: "Some values are not allowed. Check the form and try again." };
    default:
      return null;
  }
}

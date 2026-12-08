import { termLabel } from "@/lib/catalog/terms";
import type { TermSystem } from "@/lib/db/schema";

type Context = {
  subject: { name: string; term: number | null };
  program: { shortName: string | null; name: string; termSystem: TermSystem } | null;
  university?: { shortName: string | null; name: string } | null;
  schoolClass: { name: string } | null;
};

/** "PU · BCA · Semester 1 · Microprocessor" or "Class 10 · Science". */
export function resourceContextLabel(context: Context) {
  const { subject, program, university, schoolClass } = context;
  if (program && subject.term !== null) {
    return [
      university ? (university.shortName ?? university.name) : null,
      program.shortName ?? program.name,
      termLabel(program.termSystem, subject.term),
      subject.name,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return [schoolClass?.name, subject.name].filter(Boolean).join(" · ");
}

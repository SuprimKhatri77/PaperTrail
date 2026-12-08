import type { ProgramLevel, TermSystem } from "@/lib/db/schema";

const termWord: Record<TermSystem, string> = {
  semester: "Semester",
  annual: "Year",
};

const termSlugPrefix: Record<TermSystem, string> = {
  semester: "semester",
  annual: "year",
};

/** "Semester 3" or "Year 2". */
export function termLabel(system: TermSystem, term: number) {
  return `${termWord[system]} ${term}`;
}

/** "semester-3" or "year-2", used in URLs. */
export function termSlug(system: TermSystem, term: number) {
  return `${termSlugPrefix[system]}-${term}`;
}

/** Parses a term slug for a program; null when it does not belong to it. */
export function parseTermSlug(
  system: TermSystem,
  termCount: number,
  slug: string,
): number | null {
  const match = new RegExp(`^${termSlugPrefix[system]}-(\\d{1,2})$`).exec(slug);
  if (!match) return null;
  const term = Number(match[1]);
  return term >= 1 && term <= termCount ? term : null;
}

export function termNumbers(termCount: number) {
  return Array.from({ length: termCount }, (_, index) => index + 1);
}

export function termSystemLabel(system: TermSystem) {
  return system === "semester" ? "Semester-wise" : "Yearly";
}

export const programLevelLabel: Record<ProgramLevel, string> = {
  diploma: "Diploma",
  bachelor: "Bachelor's",
  master: "Master's",
  mphil: "MPhil",
  phd: "PhD",
};

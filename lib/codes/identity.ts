import type { ProjectDoc } from "@/lib/project-docs/model";

/**
 * The title, students (names and roll numbers, in any order) and university, as one comparable string. The server
 * ties a code to it (rules.ts), and a print pass (lib/print-pass) is signed for it, so the browser computes it too.
 */
export function identityOf(doc: Pick<ProjectDoc, "details">) {
  const clean = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const students = doc.details.students
    .map((student) => `${clean(student.name)}#${clean(student.rollNo)}`)
    .filter((student) => student !== "#")
    .sort();
  return JSON.stringify([doc.details.university, clean(doc.details.title), students]);
}

import { type ProjectDoc, projectDocSchema } from "@/lib/project-docs/model";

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

/**
 * The identity a print pass is signed for: the draft's as the server reads it (projectDocSchema, which can fill in a
 * report's title from an old supervisor log, say), not as the browser holds it.
 */
export function signedIdentity(doc: ProjectDoc) {
  const parsed = projectDocSchema.safeParse(doc);
  return identityOf(parsed.success ? parsed.data : doc);
}

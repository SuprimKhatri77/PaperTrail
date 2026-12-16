import type { TreePlace, TreeSubject } from "./catalog-tree";

/*
 * The sidebar branches a page can fill from data it already loaded, for
 * <TreeSubjectsSeed>: the terms of a program, or a class. Only the slug and
 * name go to the browser.
 */

type Branch = { place: TreePlace; subjects: TreeSubject[] };
type Subject = { slug: string; name: string };

/** A program's terms that have subjects (`only` narrows it to one term). Subjects arrive by term, then name. */
export function programBranches(
  program: { id: string; subjects: (Subject & { term: number | null })[] },
  only?: number,
): Branch[] {
  const byTerm = new Map<number, TreeSubject[]>();
  for (const { slug, name, term } of program.subjects) {
    if (term === null || (only !== undefined && term !== only)) continue;
    byTerm.set(term, [...(byTerm.get(term) ?? []), { slug, name }]);
  }
  return [...byTerm].map(([term, subjects]) => ({ place: { programId: program.id, term }, subjects }));
}

/** A class's subjects (by name). */
export function classBranches(schoolClass: { id: string; subjects: Subject[] }): Branch[] {
  if (schoolClass.subjects.length === 0) return [];
  return [
    { place: { classId: schoolClass.id }, subjects: schoolClass.subjects.map(({ slug, name }) => ({ slug, name })) },
  ];
}

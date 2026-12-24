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

/**
 * A class's subjects (by name), and when it has streams, each stream's and
 * those common to all (in no stream), as the tree's stream branches load them.
 */
export function classBranches(schoolClass: {
  id: string;
  subjects: (Subject & { streamIds?: string[] })[];
  streams?: { id: string }[];
}): Branch[] {
  if (schoolClass.subjects.length === 0) return [];
  const pick = (keep: (streamIds: string[]) => boolean) =>
    schoolClass.subjects.filter((subject) => keep(subject.streamIds ?? [])).map(({ slug, name }) => ({ slug, name }));
  const streams = schoolClass.streams ?? [];
  return [
    { place: { classId: schoolClass.id }, subjects: pick(() => true) },
    ...(streams.length > 0
      ? [
          { place: { classId: schoolClass.id, stream: "common" }, subjects: pick((ids) => ids.length === 0) },
          ...streams.map((stream) => ({
            place: { classId: schoolClass.id, stream: stream.id },
            subjects: pick((ids) => ids.includes(stream.id)),
          })),
        ]
      : []),
  ];
}

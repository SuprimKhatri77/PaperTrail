import { hasContent } from "./edit";
import type { ProjectDoc } from "./model";
import { headingLabel, type NumberedSection, numberSections } from "./numbering";

/*
 * What's still missing before the proposal can be submitted, in reading
 * order, each pointing at where to fix it (a section id, or "details" /
 * "abstract"). Shown as a short to-do list next to the download buttons.
 */

export type Gap = { id: string; target: string; message: string };

export function findGaps(doc: ProjectDoc): Gap[] {
  const gaps: Gap[] = [];
  const { details } = doc;
  if (!details.title.trim()) gaps.push({ id: "title", target: "details", message: "Add the project title" });
  if (!details.college.trim()) gaps.push({ id: "college", target: "details", message: "Add the college's name" });
  if (!details.students.some((student) => student.name.trim())) {
    gaps.push({ id: "students", target: "details", message: "Add the students' names" });
  }
  if (!doc.abstract.trim()) gaps.push({ id: "abstract", target: "abstract", message: "Write the abstract" });

  const { sections, captions } = numberSections(doc.sections);
  const walk = (list: NumberedSection[]) => {
    for (const section of list) {
      // A parent whose sub-sections carry the writing doesn't need its own.
      if (!hasContent(section)) {
        gaps.push({ id: `empty-${section.id}`, target: section.id, message: `${headingLabel(section)} is empty` });
      }
      for (const block of section.blocks) {
        if (block.type === "figure" && !block.imageId) {
          gaps.push({ id: `image-${block.id}`, target: section.id, message: `${captions.get(block.id)} has no image` });
        }
      }
      walk(section.children);
    }
  };
  walk(sections);
  return gaps;
}

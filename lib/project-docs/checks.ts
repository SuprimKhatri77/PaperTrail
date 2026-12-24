import { figureDrawn } from "./canvas";
import { hasContent } from "./edit";
import { type ProjectDoc, reportLike } from "./model";
import { headingLabel, type NumberedSection, numberDoc } from "./numbering";
import { universityOf } from "./universities";

/*
 * What's still missing before the proposal or report can be submitted, in
 * reading order, each pointing at where to fix it (a section id, or
 * "details", "acknowledgement", "abstract", "abbreviations"). Shown as a
 * short to-do list next to the download buttons.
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
  if (doc.kind === "internship") {
    // The cover's line and both recommendations name these.
    if (!details.role.trim())
      gaps.push({ id: "role", target: "details", message: "Add your role at the organization" });
    if (!details.organization.trim())
      gaps.push({ id: "organization", target: "details", message: "Add the organization's name" });
    if (!details.mentor.trim()) gaps.push({ id: "mentor", target: "details", message: "Add your mentor's name" });
    if (!details.supervisor.trim())
      gaps.push({ id: "supervisor", target: "details", message: "Add the supervisor's name" });
    if (!doc.acknowledgement.trim()) {
      gaps.push({ id: "acknowledgement", target: "acknowledgement", message: "Write the acknowledgement" });
    }
  }
  if (doc.kind === "report") {
    if (!details.supervisor.trim())
      gaps.push({ id: "supervisor", target: "details", message: "Add the supervisor's name" });
    if (!details.hod.trim()) gaps.push({ id: "hod", target: "details", message: "Add the Head of Department's name" });
    // Tribhuvan's letters print each signer's academic designation.
    if (universityOf(details).layout.pages === "tribhuvan") {
      if (!details.supervisorDesignation.trim())
        gaps.push({
          id: "supervisorDesignation",
          target: "details",
          message: "Add the supervisor's academic designation",
        });
      if (!details.hodDesignation.trim())
        gaps.push({
          id: "hodDesignation",
          target: "details",
          message: "Add the Head of Department's academic designation",
        });
    }
    // The declaration prints each student's roll number under their signature.
    if (details.students.some((student) => student.name.trim() && !student.rollNo.trim())) {
      gaps.push({ id: "roll", target: "details", message: "Add every student's Exam Roll No." });
    }
    if (!doc.acknowledgement.trim()) {
      gaps.push({ id: "acknowledgement", target: "acknowledgement", message: "Write the acknowledgement" });
    }
  }
  if (!doc.abstract.trim()) gaps.push({ id: "abstract", target: "abstract", message: "Write the abstract" });
  if (reportLike(doc.kind) && !doc.abbreviations.trim()) {
    gaps.push({ id: "abbreviations", target: "abbreviations", message: "List the abbreviations" });
  }

  const { sections, captions } = numberDoc(doc);
  const walk = (list: NumberedSection[]) => {
    for (const section of list) {
      // A parent whose sub-sections carry the writing doesn't need its own.
      if (!hasContent(section)) {
        gaps.push({
          id: `empty-${section.id}`,
          target: section.id,
          message: `${headingLabel(section, doc.kind, doc.details.university)} is empty`,
        });
      }
      for (const block of section.blocks) {
        // A Gantt chart or a diagram is drawn from what the student filled in; it has no image to miss.
        if (block.type === "figure" && !block.imageId && !block.gantt && !figureDrawn(block)) {
          gaps.push({ id: `image-${block.id}`, target: section.id, message: `${captions.get(block.id)} has no image` });
        }
      }
      walk(section.children);
    }
  };
  walk(sections);
  return gaps;
}

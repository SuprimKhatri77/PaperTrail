import { expect, test } from "bun:test";

import { findGaps } from "./checks";
import { newStudent, type Section, textBlock } from "./model";
import { newDoc, newProposal } from "./outlines";

test("a new proposal lists the cover, the abstract, empty sections and missing images", () => {
  const doc = newProposal("guidelines");
  const messages = findGaps(doc).map((gap) => gap.message);
  expect(messages.slice(0, 5)).toEqual([
    "Add the project title",
    "Add the college's name",
    "Add the students' names",
    "Write the abstract",
    "1. Introduction is empty",
  ]);
  expect(messages).toContain("Figure 7.1 has no image");
  expect(messages).toContain("6.3 Requirement Prioritization is empty");
});

test("a filled section drops off, and so does its parent", () => {
  const doc = newProposal("guidelines");
  const requirements = doc.sections[5];
  requirements.blocks = [];
  requirements.children[0].blocks = [textBlock("Users can sign in.")];
  const messages = findGaps(doc).map((gap) => gap.message);
  expect(messages).not.toContain("6. Requirements is empty");
  expect(messages).not.toContain("6.1 Functional Requirements is empty");
  expect(messages).toContain("6.2 Non-Functional Requirements is empty");
});

test("a new report also asks for the supervisor, HOD, acknowledgement and abbreviations", () => {
  const doc = newDoc("report", "guidelines");
  doc.details.students = [{ ...newStudent(), name: "Asha Rai" }];
  const messages = findGaps(doc).map((gap) => gap.message);
  expect(messages.slice(0, 7)).toEqual([
    "Add the project title",
    "Add the college's name",
    "Add the supervisor's name",
    "Add the Head of Department's name",
    "Add every student's Exam Roll No.",
    "Write the acknowledgement",
    "Write the abstract",
  ]);
  expect(messages).toContain("List the abbreviations");
  expect(messages).toContain("1.1 Background of the Project is empty");
  expect(messages).toContain("Figure A.1 has no image");
});

test("a Gantt chart is drawn, not an image, so it isn't listed as missing one", () => {
  const doc = newProposal("guidelines");
  const charts: string[] = [];
  const walk = (sections: Section[]) => {
    for (const section of sections) {
      for (const block of section.blocks) if (block.type === "figure" && block.gantt) charts.push(block.id);
      walk(section.children);
    }
  };
  walk(doc.sections);
  expect(charts.length).toBeGreaterThan(0);
  const ids = findGaps(doc).map((gap) => gap.id);
  for (const id of charts) expect(ids).not.toContain(`image-${id}`);
});

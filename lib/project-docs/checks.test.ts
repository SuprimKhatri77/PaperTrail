import { expect, test } from "bun:test";

import { findGaps } from "./checks";
import { newStudent, textBlock } from "./model";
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

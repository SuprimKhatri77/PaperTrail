import { expect, test } from "bun:test";

import { classBranches, programBranches } from "./tree-seed";

const program = {
  id: "p1",
  subjects: [
    { id: "a", slug: "english-i", name: "English I", term: 1 },
    { id: "b", slug: "microeconomics", name: "Microeconomics", term: 1 },
    { id: "c", slug: "statistics", name: "Business Statistics", term: 2 },
    { id: "d", slug: "loose", name: "No term", term: null },
  ],
};

test("a program's terms become the sidebar's branches, slug and name only", () => {
  expect(programBranches(program)).toEqual([
    {
      place: { programId: "p1", term: 1 },
      subjects: [
        { slug: "english-i", name: "English I" },
        { slug: "microeconomics", name: "Microeconomics" },
      ],
    },
    { place: { programId: "p1", term: 2 }, subjects: [{ slug: "statistics", name: "Business Statistics" }] },
  ]);
});

test("one term, or none when it has no subjects", () => {
  expect(programBranches(program, 2).map((branch) => branch.place)).toEqual([{ programId: "p1", term: 2 }]);
  expect(programBranches(program, 5)).toEqual([]);
});

test("a class is one branch, unless it has no subjects", () => {
  expect(classBranches({ id: "c1", subjects: [{ slug: "english", name: "English" }] })).toEqual([
    { place: { classId: "c1" }, subjects: [{ slug: "english", name: "English" }] },
  ]);
  expect(classBranches({ id: "c1", subjects: [] })).toEqual([]);
});

test("a class with streams also seeds each stream and the subjects common to all", () => {
  const schoolClass = {
    id: "c12",
    streams: [{ id: "sci" }, { id: "mgmt" }],
    subjects: [
      { slug: "english", name: "English", streamIds: [] },
      { slug: "maths", name: "Maths", streamIds: ["sci", "mgmt"] },
      { slug: "physics", name: "Physics", streamIds: ["sci"] },
    ],
  };
  expect(classBranches(schoolClass)).toEqual([
    {
      place: { classId: "c12" },
      subjects: [
        { slug: "english", name: "English" },
        { slug: "maths", name: "Maths" },
        { slug: "physics", name: "Physics" },
      ],
    },
    { place: { classId: "c12", stream: "common" }, subjects: [{ slug: "english", name: "English" }] },
    {
      place: { classId: "c12", stream: "sci" },
      subjects: [
        { slug: "maths", name: "Maths" },
        { slug: "physics", name: "Physics" },
      ],
    },
    { place: { classId: "c12", stream: "mgmt" }, subjects: [{ slug: "maths", name: "Maths" }] },
  ]);
});

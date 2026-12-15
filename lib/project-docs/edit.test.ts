import { describe, expect, test } from "bun:test";

import {
  addSectionAfter,
  addSubsection,
  depthOf,
  hasContent,
  moveBlock,
  moveSection,
  newSection,
  patchBlock,
  removeSection,
  tableEdits,
  updateSection,
} from "./edit";
import { figureBlock, textBlock, type Section } from "./model";

function tree() {
  const deep = newSection("Analysis");
  const child = { ...newSection("Requirements"), children: [deep] };
  const sections: Section[] = [newSection("Intro"), { ...newSection("Method"), children: [child] }, newSection("End")];
  return { sections, child, deep };
}

const titles = (sections: Section[]): unknown[] =>
  sections.map((section) => (section.children.length ? [section.title, titles(section.children)] : section.title));

describe("outline edits", () => {
  test("rename, add after and add a sub-section anywhere in the tree", () => {
    const { sections, child } = tree();
    let next = updateSection(sections, child.id, { title: "Requirement Identification" });
    next = addSectionAfter(next, child.id, newSection("Feasibility"));
    next = addSubsection(next, sections[0].id, newSection("Context"));
    expect(titles(next)).toEqual([
      ["Intro", ["Context"]],
      ["Method", [["Requirement Identification", ["Analysis"]], "Feasibility"]],
      "End",
    ]);
    // The original stays untouched (React state).
    expect(titles(sections)).toEqual(["Intro", ["Method", [["Requirements", ["Analysis"]]]], "End"]);
  });

  test("no fourth level", () => {
    const { sections, deep } = tree();
    expect(depthOf(sections, deep.id)).toBe(3);
    expect(addSubsection(sections, deep.id)).toBe(sections);
  });

  test("move among siblings, not past the ends; remove", () => {
    const { sections } = tree();
    expect(titles(moveSection(sections, sections[2].id, -1)).map((t) => (Array.isArray(t) ? t[0] : t))).toEqual([
      "Intro",
      "End",
      "Method",
    ]);
    expect(moveSection(sections, sections[0].id, -1)).toEqual(sections);
    expect(titles(removeSection(sections, sections[1].id))).toEqual(["Intro", "End"]);
  });

  test("patch a block by id; a block that's gone is left alone", () => {
    const figure = figureBlock("ER");
    const section = { ...newSection("A"), blocks: [textBlock("one"), figure] };
    const [patched] = patchBlock([section], section.id, figure.id, { imageId: "img" });
    expect(patched.blocks[1]).toEqual({ ...figure, imageId: "img" });
    expect(patchBlock([section], section.id, "gone", { imageId: "img" })).toEqual([section]);
  });

  test("move a block", () => {
    const section = { ...newSection("A"), blocks: [textBlock("one"), figureBlock("two")] };
    const [moved] = moveBlock([section], section.id, section.blocks[1].id, -1);
    expect(moved.blocks.map((block) => block.type)).toEqual(["figure", "text"]);
  });

  test("hasContent ignores the empty starter bullet and empty figures", () => {
    const empty = { ...newSection("A"), blocks: [textBlock("- "), figureBlock("ER")] };
    expect(hasContent(empty)).toBe(false);
    expect(hasContent({ ...empty, children: [{ ...newSection("B"), blocks: [textBlock("Hi")] }] })).toBe(true);
  });
});

describe("table edits", () => {
  test("paste from a spreadsheet grows the table", () => {
    const rows = [
      ["Priority", "Requirement"],
      ["", ""],
    ];
    expect(tableEdits.paste(rows, 1, 0, "Must\tLogin\tFunctional\r\nShould\tEmail\tFunctional\n")).toEqual([
      ["Priority", "Requirement", ""],
      ["Must", "Login", "Functional"],
      ["Should", "Email", "Functional"],
    ]);
  });

  test("paste into the first cell makes the table the pasted size when only empty cells go", () => {
    const rows = [
      ["Test Case", "Description", "Expected Result", "Actual Result", "Status"],
      ["", "", "", "", ""],
      ["", "", "", "", ""],
      ["", "", "", "", ""],
    ];
    expect(tableEdits.paste(rows, 0, 0, "ID\tCase\tExpected\tActual\nT1\tLogin\tOk\tOk\n")).toEqual([
      ["ID", "Case", "Expected", "Actual"],
      ["T1", "Login", "Ok", "Ok"],
    ]);
  });

  test("paste into the first cell never drops cells that have text", () => {
    const rows = [
      ["Test Case", "Description", "Status"],
      ["", "", "Passed by Asha Rai"],
      ["", "", ""],
    ];
    expect(tableEdits.paste(rows, 0, 0, "ID\tCase\n")).toEqual([
      ["ID", "Case", "Status"],
      ["", "", "Passed by Asha Rai"],
      ["", "", ""],
    ]);
  });

  test("the last row and column stay", () => {
    expect(tableEdits.removeRow([["a"]], 0)).toEqual([["a"]]);
    expect(tableEdits.removeColumn([["a"], ["b"]], 0)).toEqual([["a"], ["b"]]);
    expect(tableEdits.removeColumn([["a", "b"]], 0)).toEqual([["b"]]);
  });
});

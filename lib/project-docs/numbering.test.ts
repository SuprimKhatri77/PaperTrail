import { describe, expect, test } from "bun:test";

import { figureBlock, projectDocSchema, type Section, tableBlock, textBlock } from "./model";
import { captionText, flattenSections, headingLabel, numberSections } from "./numbering";
import { newProposal } from "./outlines";

function section(title: string, blocks: Section["blocks"] = [], children: Section[] = []): Section {
  return { id: crypto.randomUUID(), title, blocks, children };
}

describe("numberSections", () => {
  test("headings number by depth; captions count per top-level section", () => {
    const fig1 = figureBlock("Agile Model");
    const fig2 = figureBlock("Use Case Diagram");
    const tab1 = tableBlock("Budget");
    const fig3 = figureBlock("ER Diagram");
    const { sections, captions } = numberSections([
      section("Introduction", [textBlock("x")]),
      section("Methodology", [fig1], [section("Requirements", [tab1], [section("Analysis", [fig2])])]),
      section("Design", [fig3]),
    ]);
    const flat = flattenSections(sections).map(headingLabel);
    expect(flat).toEqual(["1. Introduction", "2. Methodology", "2.1 Requirements", "2.1.1 Analysis", "3. Design"]);
    expect(captions.get(fig1.id)).toBe("Figure 2.1");
    expect(captions.get(fig2.id)).toBe("Figure 2.2");
    expect(captions.get(tab1.id)).toBe("Table 2.1");
    expect(captions.get(fig3.id)).toBe("Figure 3.1");
  });

  test("an untitled section still gets a heading", () => {
    const { sections } = numberSections([section("  ")]);
    expect(headingLabel(sections[0])).toBe("1. Untitled section");
  });
});

test("captionText", () => {
  expect(captionText("Figure 4.1", "Use Case **Diagram**")).toBe("Figure 4.1: Use Case Diagram");
  expect(captionText("Table 2.1", "")).toBe("Table 2.1");
});

describe("outlines", () => {
  test("both starting outlines are valid documents", () => {
    for (const key of ["guidelines", "classic"] as const) {
      expect(projectDocSchema.safeParse(newProposal(key)).success).toBe(true);
    }
  });

  test("the guidelines outline has the 11 parts", () => {
    const { sections } = numberSections(newProposal("guidelines").sections);
    expect(sections.map(headingLabel)).toEqual([
      "1. Introduction",
      "2. Aim and Scope",
      "3. Objectives",
      "4. Study of Previous Systems",
      "5. Problem and Proposed Solution",
      "6. Requirements",
      "7. System Design",
      "8. Budget",
      "9. Timeline",
      "10. Conclusion",
      "11. References",
    ]);
  });
});

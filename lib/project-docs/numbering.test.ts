import { describe, expect, test } from "bun:test";

import { figureBlock, projectDocSchema, type Section, tableBlock, textBlock } from "./model";
import { captionText, flattenSections, headingLabel, numberSections } from "./numbering";
import { carryDetails, newDoc, newProposal } from "./outlines";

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
    const flat = flattenSections(sections).map((item) => headingLabel(item));
    expect(flat).toEqual(["1. Introduction", "2. Methodology", "2.1 Requirements", "2.1.1 Analysis", "3. Design"]);
    expect(captions.get(fig1.id)).toBe("Figure 2.1");
    expect(captions.get(fig2.id)).toBe("Figure 2.2");
    expect(captions.get(tab1.id)).toBe("Table 2.1");
    expect(captions.get(fig3.id)).toBe("Figure 3.1");
  });

  test("across the document: one count per kind, from the first chapter to the appendix", () => {
    const fig1 = figureBlock("Organization Hierarchy");
    const tab1 = tableBlock("Contact Information");
    const tab2 = tableBlock("Mentor's Details");
    const tab3 = tableBlock("Duration of Internship");
    const fig2 = figureBlock("Login Page");
    const { captions } = numberSections(
      [
        section("Introduction", [textBlock("x")]),
        section("Organization Details", [tab1], [section("Hierarchy", [fig1, tab2]), section("Department", [tab3])]),
        { ...section("Appendices", [fig2]), unnumbered: true },
      ],
      "document",
    );
    expect([fig1, fig2].map((block) => captions.get(block.id))).toEqual(["Figure 1", "Figure 2"]);
    expect([tab1, tab2, tab3].map((block) => captions.get(block.id))).toEqual(["Table 1", "Table 2", "Table 3"]);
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
    expect(sections.map((item) => headingLabel(item))).toEqual([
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

describe("report numbering", () => {
  test("chapters, unnumbered parts and their captions", () => {
    const fig1 = figureBlock("Gantt Chart");
    const shot = figureBlock("Landing Page");
    const log = tableBlock("Supervisor Log File");
    const { sections, captions } = numberSections([
      section("Introduction", [textBlock("x")], [section("Background", [fig1])]),
      { ...section("REFERENCES"), unnumbered: true },
      section("Design"),
      { ...section("APPENDIX", [shot], [section("Supervisor Log File", [log])]), unnumbered: true },
    ]);
    expect(flattenSections(sections).map((item) => headingLabel(item, "report"))).toEqual([
      "Chapter 1 Introduction",
      "1.1 Background",
      "REFERENCES",
      "Chapter 2 Design",
      "APPENDIX",
      "Supervisor Log File",
    ]);
    expect(captions.get(fig1.id)).toBe("Figure 1.1");
    expect(captions.get(shot.id)).toBe("Figure A.1");
    expect(captions.get(log.id)).toBe("Table A.1");
  });

  test("only top-level sections can be unnumbered", () => {
    const { sections } = numberSections([
      section("Intro", [], [{ ...section("Aside"), unnumbered: true }, section("Next")]),
    ]);
    expect(flattenSections(sections).map((item) => headingLabel(item))).toEqual(["1. Intro", "1.1 Aside", "1.2 Next"]);
  });

  test("report captions have no colon", () => {
    expect(captionText("Figure 3.1", "Gantt Chart", "report")).toBe("Figure 3.1 Gantt Chart");
  });

  test("both report outlines are valid and end with REFERENCES and APPENDIX", () => {
    for (const key of ["guidelines", "classic"] as const) {
      const doc = newDoc("report", key);
      expect(projectDocSchema.safeParse(doc).success).toBe(true);
      const { sections } = numberSections(doc.sections);
      expect(sections.map((item) => headingLabel(item, "report")).slice(-3)).toEqual([
        "Chapter 7 " + (key === "guidelines" ? "Conclusions" : "Conclusion"),
        "REFERENCES",
        "APPENDIX",
      ]);
    }
  });
});

describe("details", () => {
  test("a proposal saved before reports existed still reads", () => {
    // As stored then: without the report's fields.
    const old = JSON.parse(JSON.stringify(newProposal("guidelines")));
    for (const key of ["faculty", "supervisor", "supervisorDepartment", "hod", "letterheadId"]) delete old.details[key];
    delete old.acknowledgement;
    delete old.abbreviations;
    const parsed = projectDocSchema.safeParse(old);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.details.hod).toBe("");
    expect(parsed.data?.details.letterheadId).toBeNull();
    expect(parsed.data?.abbreviations).toBe("");
  });

  test("a draft saved before the internship report existed reads, its internship fields empty", () => {
    const old = JSON.parse(JSON.stringify(newDoc("report", "classic")));
    for (const key of ["role", "organization", "mentor", "mentorDesignation", "place"]) delete old.details[key];
    const parsed = projectDocSchema.safeParse(old);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.details).toMatchObject({
      role: "",
      organization: "",
      mentor: "",
      mentorDesignation: "",
      place: "",
    });
  });

  test("the report carries the proposal's cover details over, in its own wording", () => {
    const proposal = newProposal("classic");
    proposal.details.title = "QueueUp";
    proposal.details.college = "Sample College";
    const details = carryDetails(proposal.details, "report");
    expect(details.title).toBe("QueueUp");
    expect(details.college).toBe("Sample College");
    expect(details.degree).toBe("Bachelor of Computer Application (BCA)");
    expect(details.fulfillment).toContain("A Project Report Submitted");
  });
});

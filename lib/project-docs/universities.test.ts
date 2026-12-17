import { describe, expect, test } from "bun:test";

import { documentCss, proposalHtml, reportHtml } from "./html";
import { newStudent, projectDocSchema } from "./model";
import { carryDetails, defaultDetails, newDoc, newProposal, outlineChoices, switchFormat } from "./outlines";
import { approvalRuns } from "./report-pages";
import { reportFrontPages } from "./report-pages";
import {
  formatForProgramme,
  formatGroups,
  formatLabel,
  parseFormat,
  textWidthInches,
  universities,
  writerHref,
} from "./universities";

describe("university formats", () => {
  test("a new document follows Pokhara University's format and wording", () => {
    const details = defaultDetails("report");
    expect(details.university).toBe("pu");
    expect(details.logoSource).toBe("pu");
    expect(details.fulfillment).toBe(universities.pu.wording.report.fulfillment);
    expect(carryDetails(defaultDetails("proposal"), "report").university).toBe("pu");
  });

  test("drafts from before the choice, which held the university's name as typed, read as Pokhara's", () => {
    for (const typed of ["Pokhara University", "Tribhuvan University", "", undefined]) {
      const doc = newProposal();
      const raw = JSON.parse(JSON.stringify(doc));
      raw.details.university = typed;
      expect(projectDocSchema.parse(raw).details.university).toBe("pu");
    }
  });

  test("the cover prints the university's name and its registration number", () => {
    const proposal = newProposal();
    proposal.details.students = [{ ...newStudent(), name: "Asha Rai", regNo: "2024-1-53-0101", rollNo: "1" }];
    const html = proposalHtml(proposal, new Map());
    expect(html).toContain('<p class="pd-big">Pokhara University</p>');
    expect(html).toContain("[PU Reg.No- 2024-1-53-0101, Exam Roll No. 1]");

    const report = newDoc("report", "guidelines", { ...defaultDetails("report"), students: proposal.details.students });
    expect(reportHtml(report, new Map())).toContain("POKHARA UNIVERSITY");
    expect(
      approvalRuns(report.details)
        .map((run) => run.text)
        .join(""),
    ).toContain("PU Reg. No.: 2024-1-53-0101");
  });

  test("the page follows the format's layout: Pokhara's binding margin, italic captions and front pages", () => {
    const { layout } = universities.pu;
    expect(documentCss("proposal", "pu")).toContain("margin: 1in 1in 1in 1.5in;");
    const report = documentCss("report", "pu");
    expect(report).toContain("margin: 0 0 24pt -0.5in;");
    expect(report).toContain(
      ".pd-doc.pd-report figcaption, .pd-doc.pd-report .pd-caption { font-weight: 400; font-style: italic; }",
    );
    expect(textWidthInches(layout)).toBeCloseTo(5.77);
    const doc = newDoc("report", "guidelines");
    doc.abbreviations = "API: Application Programming Interface";
    expect(reportFrontPages(doc, { figures: true, tables: false })).toEqual(
      layout.frontPages.filter((page) => page !== "tables"),
    );
  });
});

describe("picking a format", () => {
  test("the university, then its programmes: Pokhara's BCA and BCSIT, Tribhuvan's BCA and BSc CSIT", () => {
    expect(formatGroups.map((group) => [group.short, group.formats])).toEqual([
      ["PU", ["pu", "pu-bcsit"]],
      ["TU", ["tu-bca", "tu-csit"]],
    ]);
    expect(formatLabel("tu-csit")).toBe("TU · BSc CSIT");
    expect(parseFormat("pu-bcsit")).toBe("pu-bcsit");
    expect(parseFormat("ku")).toBeNull();
    expect(parseFormat(null)).toBeNull();
  });

  test("Pokhara's BCSIT is the BCA's format in its own degree's wording", () => {
    const { pu, "pu-bcsit": bcsit } = universities;
    expect(bcsit.layout).toEqual(pu.layout);
    expect(outlineChoices("pu-bcsit", "report")).toEqual(outlineChoices("pu", "report"));
    const proposal = proposalHtml(newProposal("guidelines", defaultDetails("proposal", "pu-bcsit")), new Map());
    expect(proposal).toContain("Computer System and Information Technology");
    expect(proposal).not.toContain("Computer Application");
    expect(defaultDetails("report", "pu-bcsit").degree).toBe(
      "Bachelor of Computer System and Information Technology (BCSIT)",
    );
  });

  test("a catalog programme finds its format by short names or slugs", () => {
    expect(formatForProgramme("PU", "BCA")).toBe("pu");
    expect(formatForProgramme("pokhara-university", "bcsit")).toBe("pu-bcsit");
    expect(formatForProgramme("PU", "BCIS")).toBe("pu-bcsit");
    expect(formatForProgramme("TU", "BCA")).toBe("tu-bca");
    expect(formatForProgramme("TU", "BSc CSIT")).toBe("tu-csit");
    expect(formatForProgramme("tribhuvan-university", "bsc-csit")).toBe("tu-csit");
    expect(formatForProgramme("TU", "BBS")).toBeNull();
    expect(formatForProgramme("PurU", "BCA")).toBeNull();
    expect(formatForProgramme("KU", "BE Computer")).toBeNull();
  });

  test("the site links to the writer on a format and a kind", () => {
    expect(writerHref()).toBe("/tools/project-docs");
    expect(writerHref("tu-csit")).toBe("/tools/project-docs?format=tu-csit");
    expect(writerHref("pu-bcsit", "report")).toBe("/tools/project-docs?format=pu-bcsit&kind=report");
  });
});

describe("switching a document's format", () => {
  test("the lines still as the old format started them take the new one's wording", () => {
    const moved = switchFormat(defaultDetails("report", "pu"), "report", "tu-csit");
    const fresh = defaultDetails("report", "tu-csit");
    expect(moved).toEqual({ ...fresh, date: moved.date, students: moved.students });
  });

  test("whatever the student typed stays: the title, the people, and lines they changed", () => {
    const details = {
      ...defaultDetails("report", "pu"),
      title: "QueueUp",
      college: "Sample College",
      supervisor: "Mina Sharma",
      supervisorDesignation: "Lecturer",
      faculty: "Faculty of Our Own Naming",
      students: [{ ...newStudent(), name: "Asha Rai", regNo: "2024-1", rollNo: "1" }],
    };
    const moved = switchFormat(details, "report", "tu-bca");
    expect(moved.university).toBe("tu-bca");
    expect(moved.faculty).toBe("Faculty of Our Own Naming");
    expect(moved.department).toBe(universities["tu-bca"].department);
    expect(moved.degree).toBe(universities["tu-bca"].wording.report.degree);
    for (const key of ["title", "college", "supervisor", "supervisorDesignation", "students"] as const) {
      expect(moved[key]).toEqual(details[key]);
    }
    // And back: Pokhara's report has no line above the title.
    expect(switchFormat(moved, "report", "pu").documentLabel).toBe("");
  });

  test("the logo follows the university, unless it's the college's own image", () => {
    expect(switchFormat(defaultDetails("report", "pu"), "report", "tu-bca").logoSource).toBe("tu");
    // Pokhara's proposal starts on the college's logo; Tribhuvan's on its emblem.
    expect(switchFormat(defaultDetails("proposal", "pu"), "proposal", "tu-csit").logoSource).toBe("tu");
    const ownImage = { ...defaultDetails("proposal", "pu"), logoId: "image-1" };
    expect(switchFormat(ownImage, "proposal", "tu-csit").logoSource).toBe("own");
    expect(
      switchFormat({ ...defaultDetails("report", "pu"), logoSource: "none" as const }, "report", "tu-bca").logoSource,
    ).toBe("none");
  });
});

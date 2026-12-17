import { describe, expect, test } from "bun:test";

import { documentCss, proposalHtml, reportHtml } from "./html";
import { newStudent, projectDocSchema } from "./model";
import { carryDetails, defaultDetails, newDoc, newProposal } from "./outlines";
import { approvalRuns } from "./report-pages";
import { reportFrontPages } from "./report-pages";
import { textWidthInches, universities } from "./universities";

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

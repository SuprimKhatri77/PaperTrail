import { describe, expect, test } from "bun:test";

import { proposalHtml, reportHtml } from "./html";
import { newStudent, projectDocSchema } from "./model";
import { carryDetails, defaultDetails, newDoc, newProposal } from "./outlines";
import { approvalRuns } from "./report-pages";
import { universities } from "./universities";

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
});

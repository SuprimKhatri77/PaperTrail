import { describe, expect, test } from "bun:test";

import { documentCss, proposalHtml, reportHtml } from "./html";
import { newStudent, projectDocSchema } from "./model";
import { carryDetails, defaultDetails, newDoc, outlineChoices } from "./outlines";
import { evaluatedRuns, recommendationRuns } from "./report-pages";
import { universities } from "./universities";

const text = (runs: { text: string }[]) => runs.map((run) => run.text).join("");

function tuDoc(kind: "proposal" | "report") {
  const doc = newDoc(kind, "guidelines", defaultDetails(kind, "tu-bca"));
  const details = doc.details;
  details.title = "Queue Manager";
  details.college = "Sample Campus";
  details.collegeAddress = "Kirtipur";
  details.supervisor = "Mr. Sample Supervisor";
  details.hod = "Ms. Sample Head";
  details.students = [
    { ...newStudent(), name: "Sita Rai", regNo: "6-2-1", rollNo: "11" },
    { ...newStudent(), name: "Asha Gurung", regNo: "", rollNo: "12" },
  ];
  return doc;
}

const topTitles = (doc: ReturnType<typeof tuDoc>) => doc.sections.map((section) => section.title);

describe("Tribhuvan University's BCA format", () => {
  test("a new document starts in TU's wording, with its emblem on the report's cover", () => {
    const report = defaultDetails("report", "tu-bca");
    expect(report.faculty).toBe("Faculty of Humanities and Social Science");
    expect(report.department).toBe("Department of Computer Application");
    expect(report.documentLabel).toBe("A PROJECT REPORT");
    expect(report.logoSource).toBe("tu");
    // The proposal's cover too, as TU's specimen has it.
    expect(defaultDetails("proposal", "tu-bca").logoSource).toBe("tu");
    // The report carries on from the proposal in the same format.
    const carried = carryDetails(defaultDetails("proposal", "tu-bca"), "report");
    expect(carried.university).toBe("tu-bca");
    expect(carried.documentLabel).toBe("A PROJECT REPORT");
    // A saved TU draft reads back as TU's.
    expect(projectDocSchema.parse(JSON.parse(JSON.stringify(tuDoc("report")))).details.university).toBe("tu-bca");
  });

  test("the outlines are the guidelines' seven proposal parts and five report chapters, then the end matter", () => {
    expect(outlineChoices("tu-bca", "report").map((choice) => choice.value)).toEqual(["guidelines"]);
    expect(topTitles(tuDoc("proposal"))).toEqual([
      "Introduction",
      "Problem Statement",
      "Objectives",
      "Methodology",
      "Gantt Chart",
      "Expected Outcome",
      "References",
    ]);
    expect(topTitles(tuDoc("report"))).toEqual([
      "Introduction",
      "Background Study and Literature Review",
      "System Analysis and Design",
      "Implementation and Testing",
      "Conclusion and Future Recommendations",
      "APPENDIX",
      "REFERENCES",
      "BIBLIOGRAPHY",
    ]);
    // An outline Pokhara has and TU doesn't falls back to TU's own.
    expect(
      topTitles({
        ...tuDoc("report"),
        sections: newDoc("report", "classic", defaultDetails("report", "tu-bca")).sections,
      }),
    ).toEqual(topTitles(tuDoc("report")));
  });

  test("the pages: 1.25in binding margin and bold captions", () => {
    expect(documentCss("report", "tu-bca")).toContain("margin: 1in 1in 1in 1.25in;");
    expect(documentCss("report", "tu-bca")).not.toContain(
      ".pd-doc.pd-report figcaption, .pd-doc.pd-report .pd-caption { font-weight: 400; font-style: italic; }",
    );
    expect(documentCss("report", "tu-bca")).toContain("margin: 0 0 24pt -0.25in;");
  });

  test("the report's cover is laid out like TU's specimen", () => {
    const html = reportHtml(tuDoc("report"), new Map());
    const cover = html.slice(0, html.indexOf("</section>"));
    const order = [
      "TRIBHUVAN UNIVERSITY",
      "Faculty of Humanities and Social Science",
      "QUEUE MANAGER",
      "A PROJECT REPORT",
      "Submitted to",
      "Department of Computer Application",
      "Sample Campus",
      "Bachelor of Computer Application (BCA)",
      "Submitted by",
      "ASHA GURUNG",
      "[TU Reg.No- 6-2-1, Exam Roll No. 11]",
      "Under the Supervision of",
      "Mr. Sample Supervisor",
    ];
    const at = order.map((line) => cover.indexOf(line));
    expect(at.every((index) => index >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  test("the front pages: the recommendation and the approval signed by four, the contents before the lists", () => {
    const doc = tuDoc("report");
    doc.abbreviations = "API: Application Programming Interface";
    const html = reportHtml(doc, new Map());
    const ids = [...html.matchAll(/<section class="pd-[^"]*" id="f-([a-z]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual([
      "recommendation",
      "approval",
      "abstract",
      "acknowledgement",
      "contents",
      "abbreviations",
      "figures",
      "tables",
    ]);
    expect(html).not.toContain("Student Declaration");
    expect(html).not.toContain("Ref. No");
    const approval = html.slice(html.indexOf('id="f-approval"'), html.indexOf('id="f-abstract"'));
    for (const line of [
      "Tribhuvan University",
      "Faculty of Humanities and Social Science",
      "Sample Campus",
      "Mr. Sample Supervisor",
      "Ms. Sample Head",
      "Head of Department / Coordinator",
      "Internal Examiner",
      "External Examiner",
    ])
      expect(approval).toContain(line);

    expect(text(recommendationRuns(doc.details))).toBe(
      'I hereby recommend that this project prepared under my supervision by ASHA GURUNG and SITA RAI entitled "Queue Manager" in partial fulfillment of the requirements for the degree of Bachelor of Computer Application (BCA) is recommended for the final evaluation.',
    );
    expect(text(evaluatedRuns(doc.details))).toContain("has been evaluated. In our opinion it is satisfactory");
  });

  test("the proposal has an Abstract page only once one is written", () => {
    const doc = tuDoc("proposal");
    expect(proposalHtml(doc, new Map())).not.toContain('id="f-abstract"');
    doc.abstract = "What the project does.";
    expect(proposalHtml(doc, new Map())).toContain('id="f-abstract"');
    expect(proposalHtml(doc, new Map())).toContain("A PROJECT PROPOSAL");
  });

  test("Pokhara's documents keep their own outlines and pages", () => {
    expect(outlineChoices("pu", "report").map((choice) => choice.value)).toEqual(["guidelines", "classic"]);
    expect(universities.pu.layout.pages).toBe("pokhara");
  });
});

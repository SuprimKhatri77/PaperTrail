import { describe, expect, test } from "bun:test";

import { documentCss, proposalHtml, reportHtml } from "./html";
import { newStudent, projectDocSchema } from "./model";
import { carryDetails, defaultDetails, newDoc, outlineChoices } from "./outlines";
import { findGaps } from "./checks";
import { approvingSignatures, evaluatedRuns, recommendationRuns, recommendingSignature } from "./report-pages";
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

  test("each signature has the signer's academic designation under the role, asked for while it's empty", () => {
    const doc = tuDoc("report");
    const lines = (signature: { text: string; blank?: boolean }[]) => signature.map((run) => run.text);
    expect(lines(recommendingSignature(doc.details))).toEqual([
      "Mr. Sample Supervisor",
      "Supervisor",
      "[Academic designation]",
      "Department of Computer Application",
      "Sample Campus, Kirtipur",
    ]);
    const gaps = () => findGaps(doc).map((gap) => gap.id);
    expect(gaps()).toEqual(expect.arrayContaining(["supervisorDesignation", "hodDesignation"]));

    doc.details.supervisorDesignation = "Lecturer";
    doc.details.hodDesignation = "Associate Professor";
    const [supervisor, head] = approvingSignatures(doc.details);
    expect(lines(supervisor)[2]).toBe("Lecturer");
    expect(lines(head)).toEqual([
      "Ms. Sample Head",
      "Head of Department / Coordinator",
      "Associate Professor",
      "Department of Computer Application",
      "Sample Campus, Kirtipur",
    ]);
    expect(gaps()).not.toContain("supervisorDesignation");
    expect(gaps()).not.toContain("hodDesignation");
    const html = reportHtml(doc, new Map());
    expect(html.slice(html.indexOf('id="f-recommendation"'), html.indexOf('id="f-approval"'))).toContain("Lecturer");
    expect(html.slice(html.indexOf('id="f-approval"'), html.indexOf('id="f-abstract"'))).toContain(
      "Associate Professor",
    );
  });

  test('the report\'s chapters read "Chapter 1: Introduction", in the text and the contents', () => {
    const html = reportHtml(tuDoc("report"), new Map());
    expect(html).toContain('class="pd-chapter">Chapter 1: Introduction</h2>');
    expect(html).toContain("<span>Chapter 1: Introduction</span>");
    expect(html).toContain("<span>Chapter 5: Conclusion and Future Recommendations</span>");
    expect(html).not.toContain("Chapter 1 Introduction");
    // The proposal's parts are numbered as before.
    expect(proposalHtml(tuDoc("proposal"), new Map())).toContain(">1. Introduction</h2>");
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
    const report = newDoc("report", "guidelines", defaultDetails("report", "pu"));
    expect(reportHtml(report, new Map())).toContain(">Chapter 1 Introduction</h2>");
    // Its letters don't print a designation, so it isn't asked for.
    expect(findGaps(report).map((gap) => gap.id)).not.toContain("supervisorDesignation");
  });
});

describe("Tribhuvan University's BSc CSIT format", () => {
  const csit = (kind: "proposal" | "report", key: "guidelines" | "structured" | "object-oriented") => {
    const doc = newDoc(kind, key, defaultDetails(kind, "tu-csit"));
    doc.details.students = [{ ...newStudent(), name: "Sita Rai", regNo: "", rollNo: "11" }];
    return doc;
  };
  const titles = (sections: { title: string; children: unknown[] }[]) => sections.map((section) => section.title);

  test("starts in the Institute of Science and Technology's wording, with the report structured or object-oriented", () => {
    const details = defaultDetails("report", "tu-csit");
    expect(details.faculty).toBe("Institute of Science and Technology");
    expect(details.degree).toBe("Bachelor of Science in Computer Science and Information Technology (B.Sc. CSIT)");
    expect(outlineChoices("tu-csit", "report").map((choice) => choice.value)).toEqual([
      "structured",
      "object-oriented",
    ]);
  });

  test("the proposal's six parts, the schedule under the feasibility study", () => {
    const doc = csit("proposal", "guidelines");
    expect(titles(doc.sections)).toEqual([
      "Introduction",
      "Problem Statement",
      "Objectives",
      "Methodology",
      "Expected Outcome",
      "References",
    ]);
    const feasibility = doc.sections[3].children[1];
    expect(titles(feasibility.children)).toEqual(["Technical", "Operational", "Economic", "Schedule"]);
    expect(feasibility.children[3].blocks.some((block) => block.type === "figure" && block.gantt)).toBe(true);
  });

  test("the report's six chapters, then references, bibliography and appendices, in CSIT's order", () => {
    for (const key of ["structured", "object-oriented"] as const)
      expect(titles(csit("report", key).sections)).toEqual([
        "Introduction",
        "Background Study and Literature Review",
        "System Analysis",
        "System Design",
        "Implementation and Testing",
        "Conclusion and Future Recommendations",
        "REFERENCES",
        "BIBLIOGRAPHY",
        "APPENDIX",
      ]);
    expect(titles(csit("report", "structured").sections[0].children)).toContain("Development Methodology");
    const captions = (key: "structured" | "object-oriented") =>
      JSON.stringify(csit("report", key).sections.slice(2, 4)).match(/"caption":"[^"]+"/g);
    expect(captions("structured")).toContain('"caption":"Entity Relationship Diagram"');
    expect(captions("structured")).not.toContain('"caption":"Sequence Diagram"');
    expect(captions("object-oriented")).toContain('"caption":"Sequence Diagram"');
    expect(captions("object-oriented")).toContain('"caption":"Deployment Diagram"');
    expect(captions("object-oriented")).not.toContain('"caption":"Entity Relationship Diagram"');
  });

  test("the acknowledgement comes before the abstract; the head signs as program coordinator", () => {
    const html = reportHtml(csit("report", "structured"), new Map());
    const ids = [...html.matchAll(/<section class="pd-[^"]*" id="f-([a-z]+)"/g)].map((match) => match[1]);
    expect(ids.slice(0, 5)).toEqual(["recommendation", "approval", "acknowledgement", "abstract", "contents"]);
    expect(html).toContain("Head / Program Coordinator");
    expect(html).toContain("Institute of Science and Technology");
    expect(html).toContain(">Chapter 1: Introduction</h2>");
    expect(documentCss("report", "tu-csit")).toContain("margin: 1in 1in 1in 1.25in;");
  });
});

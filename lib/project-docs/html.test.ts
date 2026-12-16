import { describe, expect, test } from "bun:test";

import { proposalHtml, reportHtml, roman } from "./html";
import { figureBlock, newStudent, studentNumbers, tableBlock, textBlock } from "./model";
import { newDoc, newProposal } from "./outlines";

describe("proposalHtml", () => {
  test("escapes what students type", () => {
    const doc = newProposal("classic");
    doc.details.title = 'Tags <script>alert("x")</script> & more';
    doc.sections[0].blocks = [textBlock("<img src=x onerror=alert(1)> **bold**")];
    const html = proposalHtml(doc, new Map());
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; more");
    expect(html).toContain("<strong>bold</strong>");
  });

  test("the Abstract and contents titles are centred", () => {
    const html = proposalHtml(newProposal("classic"), new Map());
    expect(html).toContain('<p class="pd-front-title pd-center">Abstract</p>');
    expect(html).toContain('<p class="pd-front-title pd-center">Table of Contents</p>');
  });

  test("the References start a new page; the numbered sections before them run on", () => {
    for (const outline of ["classic", "guidelines"] as const) {
      const html = proposalHtml(newProposal(outline), new Map());
      const newPages = [...html.matchAll(/<h2 id="[^"]*" class="pd-new-page">([^<]*)<\/h2>/g)].map((match) => match[1]);
      expect(newPages).toHaveLength(1);
      expect(newPages[0]).toMatch(/^\d+\. References$/);
      expect(html).toMatch(/<h2 id="[^"]*">1\. Introduction<\/h2>/);
    }
  });

  test("escapes section ids too (they reach the HTML as id and href)", () => {
    const doc = newProposal("classic");
    doc.sections[0].id = 'x"><img src=x onerror=alert(1)>';
    const html = proposalHtml(doc, new Map());
    expect(html).not.toContain("<img src=x");
    expect(html).toContain('id="s-x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"');
  });

  test("a heading that opens on a figure or table stays with it; nested lists print inside their item", () => {
    const doc = newProposal("classic");
    const sub = doc.sections[0].children[0];
    sub.blocks = [
      textBlock(""),
      tableBlock("Test Cases", 2, 2),
      textBlock("1. Functional:\n  i. Login\n  Owners sign in."),
    ];
    const html = proposalHtml(doc, new Map());
    expect(html).toMatch(
      new RegExp(`<div class="pd-keep"><h3 id="s-${sub.id}">[^<]*</h3><p class="pd-caption pd-table-caption"`),
    );
    expect(html).toContain(
      '<ol><li data-marker="1."><p class="pd-li">Functional:</p><ol><li data-marker="i."><p class="pd-li">Login</p></li></ol><p>Owners sign in.</p></li></ol>',
    );
  });

  test("cover lines; a student's missing name or numbers show a placeholder", () => {
    const doc = newProposal("classic");
    doc.details.collegeAddress = "";
    doc.details.students = [
      { ...newStudent(), name: "Asha Rai", rollNo: "24530301" },
      { ...newStudent(), name: "Ram Sharma" },
      { ...newStudent(), regNo: "7" },
      newStudent(),
    ];
    const html = proposalHtml(doc, new Map());
    expect(html).toContain('<p class="">ASHA RAI</p><p class="">[Exam Roll No. 24530301]</p>');
    // Ram has a name only, the third student numbers only; the fully empty student is skipped.
    expect(html).toContain('<p class="">RAM SHARMA</p><p class="pd-placeholder">[PU Reg. No., Exam Roll No.]</p>');
    expect(html).toContain('<p class="pd-placeholder">[Student name]</p><p class="">[PU Reg.No- 7]</p>');
    expect(html.match(/\[Student name\]/g)).toHaveLength(1);
    expect(html).toContain('<p class="pd-placeholder pd-bold">[College address]</p>');
  });

  test("an empty proposal cover shows a placeholder for every detail", () => {
    const doc = newProposal("classic");
    doc.details = {
      ...doc.details,
      college: "",
      collegeAddress: "",
      department: "",
      documentLabel: "",
      title: "",
      submittedTo: "",
      fulfillment: "",
      degree: "",
      date: "",
      students: [newStudent()],
      logoSource: "none",
    };
    const html = proposalHtml(doc, new Map());
    for (const label of [
      "College",
      "College address",
      "Department",
      "Line above the title",
      "Project title",
      "Submitted to",
      "Fulfilment line",
      "Degree",
      "Date",
      "Student name",
      "PU Reg. No., Exam Roll No.",
    ]) {
      expect(html).toContain(`>[${label}]</p>`);
    }
    expect(html).toContain('<p class="pd-placeholder pd-big">[College]</p>');
    // The university comes with the format, so it's always there.
    expect(html).toContain('<p class="pd-big">Pokhara University</p>');
    expect(html).not.toContain("College logo");
  });

  test("a filled proposal cover has no placeholders", () => {
    const doc = newProposal("classic");
    doc.details = {
      ...doc.details,
      college: "Sample College",
      collegeAddress: "Pokhara",
      department: "Computing",
      documentLabel: "A proposal on",
      title: "Shop",
      submittedTo: "Dept",
      fulfillment: "In partial fulfilment",
      degree: "BCA",
      date: "2026",
      students: [{ ...newStudent(), name: "Asha Rai", regNo: "1", rollNo: "2" }],
      logoSource: "none",
    };
    doc.abstract = "About it.";
    expect(proposalHtml(doc, new Map())).not.toContain("pd-placeholder");
  });

  test("an empty report cover shows placeholders, including the supervision block", () => {
    const doc = newDoc("report");
    doc.details = {
      ...doc.details,
      faculty: "",
      college: "",
      title: "",
      fulfillment: "",
      degree: "",
      date: "",
      supervisor: "",
      supervisorDepartment: "",
      students: [newStudent()],
      logoSource: "none",
    };
    const html = reportHtml(doc, new Map());
    for (const label of [
      "Faculty",
      "College",
      "Project title",
      "Fulfilment line",
      "Degree",
      "Date",
      "Supervisor",
      "Supervisor's department",
      "Student name",
    ]) {
      expect(html).toContain(`>[${label.replace("'", "&#39;")}]</p>`);
    }
    expect(html).toContain("Under the Supervision of");
    doc.details.supervisor = "Ram Sharma";
    const withSupervisor = reportHtml(doc, new Map());
    expect(withSupervisor).not.toContain("[Supervisor]");
    expect(withSupervisor).toContain(">[Supervisor&#39;s department]</p>");
    doc.details.supervisorDepartment = "Computing";
    expect(reportHtml(doc, new Map())).not.toContain("[Supervisor&#39;s department]</p>");
  });

  test("the logo box shows only for the college's own logo without an image", () => {
    const doc = newProposal("classic");
    const own = (logoId: string | null) => ({
      ...doc,
      details: { ...doc.details, logoSource: "own" as const, logoId },
    });
    const image = { url: "blob:x", width: 100, height: 100 };
    expect(proposalHtml(own(null), new Map())).toContain(
      'pd-logo-placeholder" style="height:154px;width:154px">[College logo]</div>',
    );
    expect(proposalHtml(own("logo-1"), new Map())).toContain("[College logo]");
    expect(proposalHtml(own("logo-1"), new Map([["logo-1", image]]))).not.toContain("College logo");
    expect(proposalHtml({ ...doc, details: { ...doc.details, logoSource: "none" } }, new Map())).not.toContain(
      "College logo",
    );
    expect(proposalHtml({ ...doc, details: { ...doc.details, logoSource: "pu" } }, new Map())).not.toContain(
      "College logo",
    );
    const report = newDoc("report");
    expect(
      reportHtml({ ...report, details: { ...report.details, logoSource: "own", logoId: null } }, new Map()),
    ).toContain("height:101px;width:101px");
  });

  test("an empty abstract and acknowledgement say where to write them", () => {
    const proposal = newProposal("classic");
    expect(proposalHtml(proposal, new Map())).toContain("[Abstract: write it in the Abstract box]");
    expect(proposalHtml({ ...proposal, abstract: "Done." }, new Map())).not.toContain("write it in the Abstract box");
    const report = newDoc("report");
    const empty = reportHtml(report, new Map());
    expect(empty).toContain("[Abstract: write it in the Abstract box]");
    expect(empty).toContain("[Acknowledgement: write it in the Acknowledgement box]");
    const filled = reportHtml({ ...report, abstract: "A", acknowledgement: "B" }, new Map());
    expect(filled).not.toContain("write it in the");
  });

  test("the cover lists students A to Z by name, each with their own numbers; unnamed ones last", () => {
    const doc = newProposal("classic");
    doc.details.students = [
      { ...newStudent(), name: "Nima Lama", rollNo: "3" },
      { ...newStudent(), name: "", rollNo: "9" },
      { ...newStudent(), name: "asha Rai", rollNo: "1" },
      { ...newStudent(), name: "Bikash Thapa", rollNo: "2" },
    ];
    for (const html of [proposalHtml(doc, new Map()), reportHtml({ ...doc, kind: "report" }, new Map())]) {
      const order = [
        "ASHA RAI",
        "[Exam Roll No. 1]",
        "BIKASH THAPA",
        "[Exam Roll No. 2]",
        "NIMA LAMA",
        "[Exam Roll No. 3]",
        "[Exam Roll No. 9]",
      ].map((text) => html.indexOf(`>${text}</p>`));
      expect(order.every((at) => at > 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    }
  });

  test("figures without an image say so; tables print the heading row and captions", () => {
    const doc = newProposal("classic");
    const table = tableBlock("Team", 2, 2);
    table.rows = [
      ["Name", "Role"],
      ["*Asha*", "Lead"],
    ];
    doc.sections[0].blocks = [figureBlock("Context Diagram"), table];
    const html = proposalHtml(doc, new Map());
    expect(html).toContain("[Image for Figure 1.1 goes here]");
    expect(html).toContain("<figcaption>Figure 1.1: Context Diagram</figcaption>");
    expect(html).toContain("Table 1.1: Team");
    expect(html).toContain("<th>Name</th><th>Role</th>");
    expect(html).toContain("<td><em>Asha</em></td>");
  });
});

test("studentNumbers", () => {
  expect(studentNumbers("PU", " 2024-1-53-0101 ", "24530301")).toBe(
    "[PU Reg.No- 2024-1-53-0101, Exam Roll No. 24530301]",
  );
  expect(studentNumbers("PU", "", "")).toBe("");
});

describe("reportHtml", () => {
  function report() {
    const doc = newDoc("report", "guidelines");
    doc.details = {
      ...doc.details,
      title: "QueueUp",
      college: "Sample College",
      supervisor: "Ram Sharma",
      hod: "Sita Karki",
    };
    doc.details.students = [{ ...newStudent(), name: "Asha Rai", regNo: "2024-1-53-0101", rollNo: "24530301" }];
    return doc;
  }

  test("front pages in order, lists left out when empty", () => {
    const doc = report();
    const html = reportHtml(doc, new Map());
    const order = [...html.matchAll(/id="f-(\w+)"/g)].map((match) => match[1]);
    // The guidelines outline has figures and tables; no abbreviations yet.
    expect(order).toEqual([
      "declaration",
      "acceptance",
      "approval",
      "acknowledgement",
      "abstract",
      "figures",
      "tables",
      "contents",
    ]);
    doc.abbreviations = "API: Application Programming Interface";
    expect(reportHtml(doc, new Map())).toContain(
      '<ul class="pd-abbr"><li data-marker="•"><strong>API</strong>\u2002 Application Programming Interface</li></ul>',
    );
  });

  test("the contents lists the front pages, then chapters; lists link to captions", () => {
    const html = reportHtml(report(), new Map());
    expect(html).toContain('href="#f-declaration"><span>Student Declaration</span>');
    expect(html).not.toContain('href="#f-contents"');
    expect(html).toMatch(/<h2 id="s-[\w-]+" class="pd-chapter">Chapter 1 Introduction<\/h2>/);
    expect(html).toMatch(/<h2 id="s-[\w-]+" class="pd-chapter">REFERENCES<\/h2>/);
    expect(html).toContain("<figcaption>Figure 3.1 Gantt Chart</figcaption>");
    const caption = /<figure class="pd-figure[^"]*" id="b-([\w-]+)">(?:(?!<figure)[^])*?Figure 3\.1 Gantt Chart/.exec(
      html,
    );
    expect(caption).not.toBeNull();
    expect(html).toContain(`href="#b-${caption![1]}"><span>Figure 3.1 Gantt Chart</span>`);
  });

  test("escapes what students type on the fixed pages", () => {
    const doc = report();
    doc.details.supervisor = "<img src=x onerror=alert(1)>";
    doc.details.students[0].name = "<b>Asha</b>";
    const html = reportHtml(doc, new Map());
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>Asha");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  test("placeholders for missing details", () => {
    const doc = report();
    doc.details.supervisor = "";
    const html = reportHtml(doc, new Map());
    expect(html).toContain(`<span class="pd-blank">[Supervisor&#39;s name]</span>`);
    // The cover shows the supervision block with placeholders until there's a supervisor.
    // Every line of it is a placeholder, so nothing of it prints.
    expect(html).toContain(
      '<p class="pd-placeholder">Under the Supervision of</p><p class="pd-placeholder pd-bold">[Supervisor]</p>',
    );
    doc.details.supervisorDepartment = "Department of Computing";
    expect(reportHtml(doc, new Map())).toContain(
      '[Supervisor]</p><p class="pd-placeholder">Department of Computing</p>',
    );
  });
});

test("roman", () => {
  expect([1, 4, 9, 10, 14, 40].map(roman)).toEqual(["i", "iv", "ix", "x", "xiv", "xl"]);
});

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
    sub.blocks = [textBlock(""), tableBlock("Test Cases", 2, 2), textBlock("1. Functional:\n  i. Login\n  Owners sign in.")];
    const html = proposalHtml(doc, new Map());
    expect(html).toMatch(new RegExp(`<div class="pd-keep"><h3 id="s-${sub.id}">[^<]*</h3><p class="pd-caption pd-table-caption"`));
    expect(html).toContain('<ol><li data-marker="1."><p class="pd-li">Functional:</p><ol><li data-marker="i."><p class="pd-li">Login</p></li></ol><p>Owners sign in.</p></li></ol>');
  });

  test("cover lines, skipping empty students and fields", () => {
    const doc = newProposal("classic");
    doc.details.collegeAddress = "";
    doc.details.students = [{ ...newStudent(), name: "Asha Rai", rollNo: "24530301" }, newStudent()];
    const html = proposalHtml(doc, new Map());
    expect(html).toContain("<p class=\"\">ASHA RAI</p><p class=\"\">[Exam Roll No. 24530301]</p>");
    expect(html).not.toContain('class="pd-bold"></p>');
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
      const order = ["ASHA RAI", "[Exam Roll No. 1]", "BIKASH THAPA", "[Exam Roll No. 2]", "NIMA LAMA", "[Exam Roll No. 3]", "[Exam Roll No. 9]"].map((text) =>
        html.indexOf(`>${text}</p>`),
      );
      expect(order.every((at) => at > 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    }
  });

  test("figures without an image say so; tables print the heading row and captions", () => {
    const doc = newProposal("classic");
    const table = tableBlock("Team", 2, 2);
    table.rows = [["Name", "Role"], ["*Asha*", "Lead"]];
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
  expect(studentNumbers(" 2024-1-53-0101 ", "24530301")).toBe("[PU Reg.No- 2024-1-53-0101, Exam Roll No. 24530301]");
  expect(studentNumbers("", "")).toBe("");
});

describe("reportHtml", () => {
  function report() {
    const doc = newDoc("report", "guidelines");
    doc.details = { ...doc.details, title: "QueueUp", college: "Sample College", supervisor: "Ram Sharma", hod: "Sita Karki" };
    doc.details.students = [{ ...newStudent(), name: "Asha Rai", regNo: "2024-1-53-0101", rollNo: "24530301" }];
    return doc;
  }

  test("front pages in order, lists left out when empty", () => {
    const doc = report();
    const html = reportHtml(doc, new Map());
    const order = [...html.matchAll(/id="f-(\w+)"/g)].map((match) => match[1]);
    // The guidelines outline has figures and tables; no abbreviations yet.
    expect(order).toEqual(["declaration", "acceptance", "approval", "acknowledgement", "abstract", "figures", "tables", "contents"]);
    doc.abbreviations = "API: Application Programming Interface";
    expect(reportHtml(doc, new Map())).toContain('<span>•</span><strong>API</strong><span>Application Programming Interface</span>');
  });

  test("the contents lists the front pages, then chapters; lists link to captions", () => {
    const html = reportHtml(report(), new Map());
    expect(html).toContain('href="#f-declaration"><span>Student Declaration</span>');
    expect(html).not.toContain('href="#f-contents"');
    expect(html).toMatch(/<h2 id="s-[\w-]+" class="pd-chapter">Chapter 1 Introduction<\/h2>/);
    expect(html).toMatch(/<h2 id="s-[\w-]+" class="pd-chapter">REFERENCES<\/h2>/);
    expect(html).toContain("<figcaption>Figure 3.1 Gantt Chart</figcaption>");
    const caption = /<figure class="pd-figure" id="b-([\w-]+)">[^]*?Figure 3\.1 Gantt Chart/.exec(html);
    expect(caption).not.toBeNull();
    expect(html).toContain(`href="#b-${caption![1]}"><span>Figure 3.1 Gantt Chart</span>`);
  });

  test("escapes what students type on the fixed pages", () => {
    const doc = report();
    doc.details.supervisor = '<img src=x onerror=alert(1)>';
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
    // The cover leaves the supervision lines out until there's a supervisor.
    expect(html).not.toContain("Under the Supervision of");
  });
});

test("roman", () => {
  expect([1, 4, 9, 10, 14, 40].map(roman)).toEqual(["i", "iv", "ix", "x", "xiv", "xl"]);
});

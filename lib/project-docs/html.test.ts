import { describe, expect, test } from "bun:test";

import { proposalHtml } from "./html";
import { figureBlock, newStudent, studentNumbers, tableBlock, textBlock } from "./model";
import { newProposal } from "./outlines";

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

  test("escapes section ids too (they reach the HTML as id and href)", () => {
    const doc = newProposal("classic");
    doc.sections[0].id = 'x"><img src=x onerror=alert(1)>';
    const html = proposalHtml(doc, new Map());
    expect(html).not.toContain("<img src=x");
    expect(html).toContain('id="s-x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"');
  });

  test("cover lines, skipping empty students and fields", () => {
    const doc = newProposal("classic");
    doc.details.collegeAddress = "";
    doc.details.students = [{ ...newStudent(), name: "Asha Rai", rollNo: "24530301" }, newStudent()];
    const html = proposalHtml(doc, new Map());
    expect(html).toContain("<p class=\"\">ASHA RAI</p><p class=\"\">[Exam Roll No. 24530301]</p>");
    expect(html).not.toContain('class="pd-bold"></p>');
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

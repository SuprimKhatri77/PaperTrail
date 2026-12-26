import { describe, expect, test } from "bun:test";

import { identityOf, signedIdentity } from "@/lib/codes/identity";

import { reportHtml } from "./html";
import { newStudent, projectDocSchema, type Section, supervisorLogColumns, tableBlock, textBlock } from "./model";
import { captionList, numberSections } from "./numbering";
import { newDoc } from "./outlines";

function report() {
  const doc = newDoc("report", "guidelines");
  doc.details.title = "Queue Manager";
  doc.details.supervisor = "Mr. Sample Supervisor";
  doc.details.students = [
    { ...newStudent(), name: "Sita Rai", rollNo: "11" },
    { ...newStudent(), name: "Asha Gurung", rollNo: "" },
  ];
  return doc;
}

const find = (sections: Section[], title: string): Section | undefined =>
  sections.find((section) => section.title === title) ??
  find(
    sections.flatMap((section) => section.children),
    title,
  );

describe("the supervisor log", () => {
  test("a new report has it as a block of its own under the APPENDIX", () => {
    const log = find(report().sections, "Supervisor Log File")!;
    expect(log.blocks.map((block) => block.type)).toEqual(["supervisorLog"]);
    const [block] = log.blocks;
    expect(block.type === "supervisorLog" && block.rows[0]).toEqual(supervisorLogColumns);
  });

  test("in the pages: a page of its own, the names from the details, no caption, and the students' signatures", () => {
    const doc = report();
    const html = reportHtml(doc, new Map());
    expect(html).toMatch(/<h3 id="s-[^"]+" class="pd-chapter">Supervisor Log File<\/h3>/);
    expect(html).toContain(
      '<p class="pd-log-name pd-log-first"><strong>Name of supervisor: </strong>Mr. Sample Supervisor</p>',
    );
    expect(html).toContain("<strong>Name of Project: </strong>&quot;Queue Manager&quot;");
    expect(html).not.toContain("Table A.1");
    // Not in the contents, which ends at APPENDIX as the approved report's does.
    expect(html.match(/Supervisor Log File/g)).toHaveLength(1);
    expect(html).toMatch(/<span>APPENDIX<\/span>/);
    const signs = html.slice(html.indexOf("pd-log-signs"));
    // A to Z, like the cover.
    expect(signs.indexOf("Asha Gurung")).toBeLessThan(signs.indexOf("Sita Rai"));
    expect(signs).toContain("Roll No: (11)");
    const { sections, captions } = numberSections(doc.sections);
    expect(captionList(sections, captions, "table", "report").some((entry) => /supervisor/i.test(entry.text))).toBe(
      false,
    );
  });

  test("names not filled in yet show where they go", () => {
    const doc = report();
    doc.details.supervisor = "";
    doc.details.students = [];
    const html = reportHtml(doc, new Map());
    expect(html).toContain("[Supervisor&#39;s name]");
    expect(html.slice(html.indexOf("pd-log-signs"))).toContain("[Student&#39;s name]");
  });

  test("a draft from before it was a block is upgraded: the rows kept, typed names filling empty details", () => {
    const doc = report();
    doc.details.supervisor = "";
    doc.details.title = "";
    const table = tableBlock("Supervisor Log File", 5, 2);
    table.rows[1][0] = "2083/04/05";
    const appendix = find(doc.sections, "Supervisor Log File")!;
    appendix.blocks = [textBlock("**Name of supervisor:sup**\n**Name of project:** qms"), table];
    const parsed = projectDocSchema.parse(JSON.parse(JSON.stringify(doc)));
    const [block] = find(parsed.sections, "Supervisor Log File")!.blocks;
    expect(block).toEqual({ id: table.id, type: "supervisorLog", rows: table.rows });
    expect(parsed.details.supervisor).toBe("sup");
    expect(parsed.details.title).toBe("qms");
    // The server signs a print pass for the parsed draft: the browser checks it against the same, not the typed one.
    expect(identityOf(doc)).not.toBe(identityOf(parsed));
    expect(signedIdentity(doc)).toBe(identityOf(parsed));
  });

  test("the upgrade keeps details already filled in, and leaves a log written some other way alone", () => {
    const doc = report();
    const appendix = find(doc.sections, "Supervisor Log File")!;
    appendix.blocks = [
      textBlock("**Name of supervisor:** Someone else\n**Name of project:** "),
      tableBlock("Supervisor Log File"),
    ];
    const parsed = projectDocSchema.parse(JSON.parse(JSON.stringify(doc)));
    expect(parsed.details.supervisor).toBe("Mr. Sample Supervisor");
    expect(parsed.details.title).toBe("Queue Manager");

    const own = [textBlock("**Name of supervisor:** X\nMet every Friday."), tableBlock("Supervisor Log File")];
    appendix.blocks = own;
    const kept = projectDocSchema.parse(JSON.parse(JSON.stringify(doc)));
    expect(find(kept.sections, "Supervisor Log File")!.blocks.map((block) => block.type)).toEqual(["text", "table"]);
  });
});

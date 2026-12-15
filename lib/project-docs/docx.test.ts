import { describe, expect, test } from "bun:test";
import { Packer } from "docx";
import { buildProposalDocument } from "./docx";
import type { ImageMap } from "./images";
import { textBlock, tableBlock, figureBlock, newStudent, type ProjectDoc, type Section } from "./model";
import { newProposal } from "./outlines";

// A 1x1 transparent PNG.
const png = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

function find(sections: Section[], title: string): Section | undefined {
  for (const section of sections) {
    if (section.title === title) return section;
    const inner = find(section.children, title);
    if (inner) return inner;
  }
  return undefined;
}

/** The files in a .docx (a zip), read from its central directory; entries are stored or deflated. */
function unzip(zip: Uint8Array): Record<string, string> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (view.getUint32(end, true) !== 0x06054b50) end--;
  const count = view.getUint16(end + 10, true);
  let entry = view.getUint32(end + 16, true);
  const files: Record<string, string> = {};
  for (let index = 0; index < count; index++) {
    const method = view.getUint16(entry + 10, true);
    const size = view.getUint32(entry + 20, true);
    const nameLength = view.getUint16(entry + 28, true);
    const extraLength = view.getUint16(entry + 30, true);
    const commentLength = view.getUint16(entry + 32, true);
    const local = view.getUint32(entry + 42, true);
    const name = new TextDecoder().decode(zip.subarray(entry + 46, entry + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = zip.subarray(start, start + size);
    files[name] = new TextDecoder().decode(method === 8 ? Bun.inflateSync(data.slice()) : data);
    entry += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

async function build() {
  const doc: ProjectDoc = newProposal("guidelines");
  doc.details.title = "QueueUp";
  doc.details.college = "Test College";
  doc.details.students = [
    { ...newStudent(), name: "Asha Rai", regNo: "2022-1-1", rollNo: "24530398" },
    { ...newStudent(), name: "Bikash Thapa", regNo: "", rollNo: "24530399" },
  ];
  doc.abstract = "An abstract.";
  const intro = doc.sections[0];
  intro.blocks = [
    textBlock("**Bold** intro\n- item one\ni. first"),
    { ...tableBlock("Team", 2, 2), rows: [["Name", "Role"], ["*Asha*"]] },
  ];
  const er = figureBlock("Entity Relationship Diagram");
  er.imageId = "er";
  find(doc.sections, "ER Diagram")!.blocks = [er];
  const images: ImageMap = new Map([["er", { id: "er", type: "png", width: 1, height: 1, data: png }]]);

  const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, images))));
  return { document: files["word/document.xml"], styles: files["word/styles.xml"], files: Object.keys(files) };
}

describe("buildProposalDocument", () => {
  test("prints headings, cover, captions and the table of contents field", async () => {
    const { document } = await build();
    expect(document).toContain("1. Introduction");
    expect(document).toContain("6.1 Functional Requirements");
    expect(document).toContain("&quot;QueueUp&quot;");
    expect(document).toContain("ASHA RAI");
    expect(document).toContain("[PU Reg.No- 2022-1-1, Exam Roll No. 24530398]");
    expect(document).toContain("[Exam Roll No. 24530399]");
    expect(document).toContain("Figure 7.1: Entity Relationship Diagram");
    expect(document).toContain("[Image for Figure 7.2 goes here]");
    expect(document).toContain("Table 1.1: Team");
    // Cell marks print as italics, not as asterisks.
    expect(document).not.toContain("*Asha*");
    expect(document).toMatch(/<w:i\/>(?:(?!<\/w:r>)[\s\S])*Asha/);
    expect(document).toMatch(/TOC [^<]*\\o &quot;1-3&quot;/);
  });

  test("lists and the image are written", async () => {
    const { document, files } = await build();
    expect(document).toContain("<w:numPr>");
    expect(document).toContain("<w:tab/>");
    expect(files.some((f) => f.startsWith("word/media/"))).toBe(true);
  });

  test("numbers body pages from 1 and styles headings in Times New Roman 16pt", async () => {
    const { document, styles } = await build();
    expect(document).toMatch(/<w:pgNumType[^>]*w:start="1"/);
    const heading = styles.match(/<w:style[^>]*w:styleId="Heading1"[\s\S]*?<\/w:style>/)?.[0] ?? "";
    expect(heading).toContain('<w:sz w:val="32"/>');
    expect(heading).toContain("Times New Roman");
  });
});

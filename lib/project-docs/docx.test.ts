import { describe, expect, test } from "bun:test";
import { Packer } from "docx";
import { buildProposalDocument, buildReportDocument, documentDocxBlob } from "./docx";
import type { ImageMap } from "./images";
import { textBlock, tableBlock, figureBlock, newStudent, type ProjectDoc, type Section } from "./model";
import { ganttFigure } from "./gantt";
import { diagramImageKey, figureOfUseCases } from "./use-case";
import { defaultDetails, newDoc, newProposal } from "./outlines";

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
    {
      ...newStudent(),
      name: "Asha Rai",
      regNo: "2022-1-1",
      rollNo: "24530398",
    },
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
  return {
    document: files["word/document.xml"],
    styles: files["word/styles.xml"],
    files: Object.keys(files),
  };
}

describe("buildProposalDocument", () => {
  test("prints headings, cover, captions and the table of contents field", async () => {
    const { document } = await build();
    expect(document).toContain("1. Introduction");
    expect(document).toContain("6.1 Functional Requirements");
    expect(document).toContain("&quot;QueueUp&quot;");
    expect(document).toContain("Pokhara University");
    expect(document).toContain("ASHA RAI");
    expect(document).toContain("[PU Reg.No- 2022-1-1, Exam Roll No. 24530398]");
    expect(document).toContain("[Exam Roll No. 24530399]");
    expect(document).toContain("Figure 7.1: Entity Relationship Diagram");
    // 7.2 is the drawn use case diagram (its picture for Word comes from the browser); 7.3 waits for an image.
    expect(document).toContain("[Diagram for Figure 7.2 goes here]");
    expect(document).toContain("[Image for Figure 7.3 goes here]");
    expect(document).toContain("Table 1.1: Team");
    // Cell marks print as italics, not as asterisks.
    expect(document).not.toContain("*Asha*");
    expect(document).toMatch(/<w:i\/>(?:(?!<\/w:r>)[\s\S])*Asha/);
    expect(document).toMatch(/TOC [^<]*\\o &quot;1-3&quot;/);
  });

  test("the References heading starts a new page; other sections run on", async () => {
    const { document } = await build();
    const breaks = [
      ...document.matchAll(
        /<w:p>(?:(?!<\/w:p>)[\s\S])*?<w:pageBreakBefore\/>(?:(?!<\/w:p>)[\s\S])*?<w:t[^>]*>([^<]*)<\/w:t>/g,
      ),
    ].map((match) => match[1]);
    expect(breaks.filter((text) => /^\d+\. /.test(text))).toEqual([expect.stringMatching(/^\d+\. References$/)]);
  });

  test("the Abstract title is centred", async () => {
    const { document } = await build();
    expect(document).toMatch(/<w:jc w:val="center"\/>(?:(?!<\/w:p>)[\s\S])*>Abstract</);
  });

  test("lists and the image are written", async () => {
    const { document, files } = await build();
    expect(document).toContain("<w:numPr>");
    expect(document).toContain("<w:tab/>");
    expect(files.some((f) => f.startsWith("word/media/"))).toBe(true);
  });

  test("lists follow the document's list style, whatever was typed", async () => {
    const xml = async (listStyle: "alpha" | "disc", text: string) => {
      const doc = newProposal("guidelines");
      doc.details.listStyle = listStyle;
      doc.sections[0].blocks = [textBlock(text)];
      const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))));
      return { document: files["word/document.xml"], numbering: files["word/numbering.xml"] };
    };
    // Bullets typed in a lettered document: typed-out letters, no Word bullets.
    const lettered = await xml("alpha", "- Queue\n- Notify");
    expect(lettered.document).toContain(">a.</w:t>");
    expect(lettered.document).toContain(">b.</w:t>");
    expect(lettered.document).not.toContain("<w:numPr>");
    // Numbers typed in a bulleted document: Word's own bullet lists, • then o.
    const bulleted = await xml("disc", "1. One\n  2. Sub");
    expect(bulleted.document).not.toContain(">1.</w:t>");
    const ids = [...bulleted.document.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"\/>/g)].map((match) =>
      match.slice(1),
    );
    expect(ids.map(([level]) => level)).toEqual(["0", "1"]);
    expect(ids[0][1]).not.toBe(ids[1][1]);
    expect(bulleted.numbering).toContain('<w:lvlText w:val="o"/>');
  });

  test("the cover lists students A to Z", async () => {
    for (const kind of ["proposal", "report"] as const) {
      const doc = kind === "proposal" ? newProposal("guidelines") : newDoc("report", "guidelines");
      doc.details.students = [
        { ...newStudent(), name: "Nima Lama" },
        { ...newStudent(), name: "asha Rai" },
        { ...newStudent(), name: "Bikash Thapa" },
      ];
      const build = kind === "proposal" ? buildProposalDocument : buildReportDocument;
      const xml = unzip(new Uint8Array(await Packer.toBuffer(build(doc, new Map()))))["word/document.xml"];
      const at = ["ASHA RAI", "BIKASH THAPA", "NIMA LAMA"].map((name) => xml.indexOf(name));
      expect(at.every((index) => index > 0)).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    }
  });

  test("bullets nested past three levels keep indenting, like the preview", async () => {
    const doc = newProposal("guidelines");
    doc.sections[0].blocks = [textBlock("- one\n  - two\n    - three\n      - four\n        - five")];
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))));
    const levels = [...files["word/document.xml"].matchAll(/<w:ilvl w:val="(\d)"\/>/g)].map((match) => match[1]);
    expect(levels).toEqual(["0", "1", "2", "3", "4"]);
    expect(files["word/numbering.xml"]).toMatch(
      /<w:lvl w:ilvl="4"[\s\S]*?<w:lvlText w:val="o"\/>[\s\S]*?<w:ind w:left="2448"/,
    );
  });

  test("numbers body pages from 1 and styles headings in Times New Roman 16pt", async () => {
    const { document, styles } = await build();
    expect(document).toMatch(/<w:pgNumType[^>]*w:start="1"/);
    const heading = styles.match(/<w:style[^>]*w:styleId="Heading1"[\s\S]*?<\/w:style>/)?.[0] ?? "";
    expect(heading).toContain('<w:sz w:val="32"/>');
    expect(heading).toContain("Times New Roman");
  });
});

async function buildReport(withTable = false) {
  const doc: ProjectDoc = newDoc("report", "guidelines");
  doc.details.title = "QueueUp";
  doc.details.college = "Sample College";
  doc.details.supervisor = "Mr. Sample Supervisor";
  doc.details.supervisorDepartment = "Department of Computer Science";
  doc.details.hod = "Mr. Sample Head";
  doc.details.students = [
    {
      ...newStudent(),
      name: "Asha Rai",
      regNo: "2022-1-1",
      rollNo: "24530398",
    },
  ];
  doc.abstract = "An abstract.";
  doc.acknowledgement = "Thanks to everyone.";
  doc.abbreviations = "API: Application Programming Interface";
  // The outline brings its own tables and figures; start from none.
  const clear = (list: Section[]) => list.forEach((section) => ((section.blocks = []), clear(section.children)));
  clear(doc.sections);
  const intro = doc.sections[0];
  intro.blocks = withTable
    ? [
        {
          ...tableBlock("Team", 2, 2),
          rows: [
            ["Name", "Role"],
            ["Asha", "Dev"],
          ],
        },
      ]
    : [];
  const er = figureBlock("Entity Relationship Diagram");
  er.imageId = "er";
  doc.sections[1].blocks = [er];
  const images: ImageMap = new Map([["er", { id: "er", type: "png", width: 1, height: 1, data: png }]]);
  const files = unzip(new Uint8Array(await Packer.toBuffer(buildReportDocument(doc, images))));
  return {
    document: files["word/document.xml"],
    styles: files["word/styles.xml"],
  };
}

describe("buildReportDocument", () => {
  test("numbers front pages in roman and the body in decimal from 1", async () => {
    const { document } = await buildReport();
    expect(document).toContain('w:fmt="lowerRoman"');
    expect(document).toContain("POKHARA UNIVERSITY");
    expect(document).toMatch(
      /<w:pgNumType[^>]*w:fmt="decimal"[^>]*w:start="1"|<w:pgNumType[^>]*w:start="1"[^>]*w:fmt="decimal"/,
    );
  });

  test("prints chapter headings, the declaration and the front pages", async () => {
    const { document } = await buildReport();
    expect(document).toContain("Chapter 1 Introduction");
    expect(document).toContain("hereby declare");
    for (const title of [
      "Student Declaration",
      "Supervisor Acceptance",
      "Letter of Approval",
      "Acknowledgement",
      "List of Abbreviations",
    ]) {
      expect(document).toContain(title);
    }
    expect(document).toContain("Ref. No");
    expect(document).toContain("Table of Contents");
  });

  test("the letter of approval keeps the margins, its text reaching out to 1 inch, and the numbering carries on", async () => {
    const { document } = await buildReport();
    const parts = document.split("<w:sectPr");
    const at = parts.findIndex((part) => part.includes(">Letter of Approval<"));
    // Its section's properties open the next part.
    const approval = parts[at + 1].slice(0, parts[at + 1].indexOf("</w:sectPr>"));
    expect(approval).toContain('w:left="2160"');
    expect(approval).not.toContain("w:start=");
    expect(approval).toContain("lowerRoman");
    const text = parts[at].split("<w:p>").find((paragraph) => paragraph.includes("Certified that")) ?? "";
    expect(text).toContain('w:left="-720"');
    // The letterhead and "Ref. No" sit above the title on the same page: the section break starts the page.
    const title = document.split("<w:p>").find((paragraph) => paragraph.includes("Letter of Approval")) ?? "";
    expect(title).toContain("FrontTitle");
    expect(title).not.toContain("pageBreakBefore");
  });

  test("the lists of figures and tables pick up the caption styles; the contents lists front titles", async () => {
    const { document } = await buildReport(true);
    expect(document).toMatch(/TOC [^<]*\\t &quot;Figure Caption,1&quot;/);
    expect(document).toMatch(/TOC [^<]*\\t &quot;Table Caption,1&quot;/);
    expect(document).toMatch(/TOC [^<]*\\o &quot;1-3&quot;[^<]*Front Title,1/);
  });

  test("report captions are italic, not bold, with no colon", async () => {
    const { document, styles } = await buildReport(true);
    expect(document).toContain("Figure 2.1 Entity Relationship Diagram");
    expect(document).not.toContain("Figure 2.1: ");
    expect(document).toContain("Table 1.1 Team");
    const style = styles.match(/<w:style[^>]*w:styleId="FigureCaption"[\s\S]*?<\/w:style>/)?.[0] ?? "";
    expect(style).toContain("<w:i/>");
    expect(style).not.toContain("<w:b/>");
  });

  test("a report without tables has no List of Tables", async () => {
    const without = await buildReport(false);
    expect(without.document).not.toContain("List of Tables");
    const withTable = await buildReport(true);
    expect(withTable.document).toContain("List of Tables");
  });

  test("documentDocxBlob picks the builder by kind", async () => {
    const report = newDoc("report", "guidelines");
    const files = unzip(new Uint8Array(await (await documentDocxBlob(report, new Map())).arrayBuffer()));
    expect(files["word/document.xml"]).toContain("Student Declaration");
    const proposal = unzip(
      new Uint8Array(await (await documentDocxBlob(newProposal("guidelines"), new Map())).arrayBuffer()),
    );
    expect(proposal["word/document.xml"]).not.toContain("Student Declaration");
  });
});

describe("Gantt charts in Word", () => {
  test("a Gantt chart is a table with the weeks merged over their numbers and the bars shaded, then its caption", async () => {
    const doc = newProposal("guidelines");
    const figure = ganttFigure();
    figure.gantt = { unit: "month", periods: 4, tasks: [{ id: "t1", name: "Design", step: false, start: 2, end: 3 }] };
    doc.sections[0].blocks = [figure];
    const xml = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))))[
      "word/document.xml"
    ];
    expect(xml).toContain('<w:gridSpan w:val="4"/>');
    expect(xml).toContain(">Months<");
    const chart = xml.slice(xml.indexOf(">Months<"), xml.indexOf("Figure 1.1: Gantt Chart"));
    expect(chart).toContain(">Design<");
    expect(chart.match(/w:fill="595959"/g)).toHaveLength(2);

    figure.gantt.tasks[0].color = "purple";
    const purple = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))))[
      "word/document.xml"
    ];
    expect(purple.match(/w:fill="7030A0"/g)).toHaveLength(2);
  });

  test("its text, and a table's, at the size the student picked; the usual size otherwise", async () => {
    const xmlOf = async (blocks: ProjectDoc["sections"][number]["blocks"]) => {
      const doc = newProposal("guidelines");
      doc.sections[0].blocks = blocks;
      return unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))))["word/document.xml"];
    };
    // The sizes inside the (first) table.
    const sizes = (xml: string) =>
      new Set(
        [...xml.slice(xml.indexOf("<w:tbl>"), xml.indexOf("</w:tbl>")).matchAll(/<w:sz w:val="(\d+)"\/>/g)].map(
          (match) => match[1],
        ),
      );
    // Word counts in half-points.
    expect(sizes(await xmlOf([ganttFigure()]))).toContain("20");
    expect(sizes(await xmlOf([{ ...ganttFigure(), textSize: 8 }]))).toContain("16");
    expect(sizes(await xmlOf([{ ...ganttFigure(), textSize: 8 }]))).not.toContain("20");
    const table = {
      ...tableBlock("Budget", 2, 2),
      rows: [
        ["Item", "Cost"],
        ["Domain", "1,500"],
      ],
    };
    expect(await xmlOf([table])).toContain('<w:trHeight w:val="400" w:hRule="atLeast"/>');
    const small = await xmlOf([{ ...table, textSize: 9 }]);
    expect(small).toContain('<w:trHeight w:val="300" w:hRule="atLeast"/>');
    expect([...sizes(small)]).toEqual(["18"]);
  });
});

describe("Use case diagrams in Word", () => {
  test("a diagram is its SVG with the browser's PNG to fall back on, the project title on its box", async () => {
    const doc = newProposal("guidelines");
    doc.details.title = "Library Management System";
    const figure = figureOfUseCases();
    doc.sections[0].blocks = [figure];
    const images: ImageMap = new Map([
      [diagramImageKey(figure.id), { id: diagramImageKey(figure.id), type: "png", width: 1, height: 1, data: png }],
    ]);
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, images))));
    const svg = Object.entries(files).find(([name]) => name.startsWith("word/media/") && name.endsWith(".svg"))?.[1];
    expect(svg).toContain(">Library Management System<");
    expect(svg).toContain(">Log in<");
    expect(Object.keys(files).some((name) => name.startsWith("word/media/") && name.endsWith(".png"))).toBe(true);
    expect(files["word/document.xml"]).toContain("svgBlip");
    expect(files["word/document.xml"]).toContain("Figure 1.1: Use Case Diagram");
  });

  test("without the PNG it says where the diagram goes, and never prints the image kept from before", async () => {
    const doc = newProposal("guidelines");
    const figure = { ...figureOfUseCases(), imageId: "old" };
    doc.sections[0].blocks = [figure];
    const images: ImageMap = new Map([["old", { id: "old", type: "png", width: 1, height: 1, data: png }]]);
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, images))));
    expect(files["word/document.xml"]).toContain("[Diagram for Figure 1.1 goes here]");
    expect(Object.keys(files).some((name) => name.startsWith("word/media/"))).toBe(false);
  });
});

describe("Canvas drawings in Word", () => {
  const drawing = {
    elements: [],
    svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>Drawn</text></svg>',
    width: 400,
    height: 300,
  };

  test("a drawing from the canvas is the browser's PNG alone, at its printed size, over the lists' diagram", async () => {
    const doc = newProposal("guidelines");
    const figure = { ...figureOfUseCases(), canvas: drawing };
    doc.sections[0].blocks = [figure];
    const images: ImageMap = new Map([
      [diagramImageKey(figure.id), { id: diagramImageKey(figure.id), type: "png", width: 1, height: 1, data: png }],
    ]);
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, images))));
    const media = Object.keys(files).filter((name) => name.startsWith("word/media/"));
    expect(media).toHaveLength(1);
    expect(media[0]).toEndWith(".png");
    expect(files["word/document.xml"]).not.toContain("svgBlip");
    // 400 × 300 CSS pixels, in EMUs (9525 a pixel).
    expect(files["word/document.xml"]).toContain('cx="3810000" cy="2857500"');
    expect(files["word/document.xml"]).toContain("Figure 1.1: Use Case Diagram");
  });

  test("made smaller, it goes in at that share of its printed size", async () => {
    const doc = newProposal("guidelines");
    const figure = { ...figureOfUseCases(), canvas: drawing, scale: 50 };
    doc.sections[0].blocks = [figure];
    const images: ImageMap = new Map([
      [diagramImageKey(figure.id), { id: diagramImageKey(figure.id), type: "png", width: 1, height: 1, data: png }],
    ]);
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, images))));
    // 200 × 150 CSS pixels.
    expect(files["word/document.xml"]).toContain('cx="1905000" cy="1428750"');
  });

  test("without the PNG it says where the drawing goes", async () => {
    const doc = newProposal("guidelines");
    doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: drawing }];
    const files = unzip(new Uint8Array(await Packer.toBuffer(buildProposalDocument(doc, new Map()))));
    expect(files["word/document.xml"]).toContain("[Diagram for Figure 1.1 goes here]");
    expect(Object.keys(files).some((name) => name.startsWith("word/media/"))).toBe(false);
  });
});

describe("the supervisor log in Word", () => {
  test("a new page, the title centred, no caption, and a signature for each student", async () => {
    const doc = newDoc("report", "guidelines");
    doc.details.title = "Queue Manager";
    doc.details.supervisor = "Mr. Sample Supervisor";
    doc.details.students = [{ ...newStudent(), name: "Sita Rai", rollNo: "11" }];
    const xml = unzip(new Uint8Array(await Packer.toBuffer(buildReportDocument(doc, new Map()))))["word/document.xml"];
    const at = xml.lastIndexOf(">Supervisor Log File<");
    const heading = xml.slice(xml.lastIndexOf("<w:p>", at), at);
    expect(heading).toContain("<w:pageBreakBefore/>");
    expect(heading).toContain('<w:jc w:val="center"/>');
    // Out of the contents: a heading's look without a heading's outline level.
    expect(heading).toContain('<w:pStyle w:val="AppendixHeading2"/>');
    const log = xml.slice(at);
    expect(log).toContain("Name of supervisor: ");
    expect(log).toContain("Mr. Sample Supervisor");
    expect(log).toContain("Roll No: (11)");
    expect(log).toContain(">Date<");
    expect(log).toContain("Length of session");
    expect(xml).not.toContain("Table A.1");
  });
});

describe("Tribhuvan University's BCA format in Word", () => {
  async function tuFiles(kind: "proposal" | "report", abstract = "") {
    const doc = newDoc(kind, "guidelines", defaultDetails(kind, "tu-bca"));
    doc.details.title = "Queue Manager";
    doc.details.college = "Sample Campus";
    doc.details.supervisor = "Mr. Sample Supervisor";
    doc.details.supervisorDesignation = "Lecturer";
    doc.details.hodDesignation = "Associate Professor";
    doc.details.students = [{ ...newStudent(), name: "Sita Rai", regNo: "", rollNo: "11" }];
    doc.abstract = abstract;
    const built = kind === "report" ? buildReportDocument(doc, new Map()) : buildProposalDocument(doc, new Map());
    const files = unzip(new Uint8Array(await Packer.toBuffer(built)));
    return { document: files["word/document.xml"], styles: files["word/styles.xml"] };
  }

  test("A4 with a 1.25in binding margin, tables as wide as the text, bold captions", async () => {
    const { document, styles } = await tuFiles("report");
    expect(document).toContain('w:left="1800"');
    expect(document).not.toContain('w:left="2160"');
    // 8.27in less 1.25in and 1in, in twips.
    expect(document).toContain('w:w="8666"');
    const style = styles.match(/<w:style[^>]*w:styleId="FigureCaption"[\s\S]*?<\/w:style>/)?.[0] ?? "";
    expect(style).toContain("<w:b/>");
    expect(style).not.toContain("<w:i/>");
  });

  test("the cover and letters follow TU's specimens; no declaration or letterhead", async () => {
    const { document } = await tuFiles("report");
    for (const line of [
      "TRIBHUVAN UNIVERSITY",
      "QUEUE MANAGER",
      "A PROJECT REPORT",
      "Supervisor&apos;s Recommendation",
      "I hereby recommend that this project prepared under my supervision by ",
      "Head of Department / Coordinator",
      "Lecturer",
      "Associate Professor",
      "Internal Examiner",
      "External Examiner",
      ">Chapter 1: Introduction<",
    ])
      expect(document).toContain(line);
    expect(document).not.toContain("Student Declaration");
    expect(document).not.toContain("Ref. No");
    // The contents comes before the lists, as TU's guidelines order them.
    expect(document.indexOf(">Table of Contents<")).toBeLessThan(document.indexOf("Figure Caption,1"));
  });

  test("the proposal has an Abstract only once one is written", async () => {
    expect((await tuFiles("proposal")).document).not.toContain(">Abstract<");
    expect((await tuFiles("proposal", "What it does.")).document).toContain(">Abstract<");
    expect((await tuFiles("proposal")).document).toContain("A PROJECT PROPOSAL");
  });
});

describe("the internship report in Word", () => {
  async function internshipFiles(edit?: (doc: ProjectDoc) => void) {
    const doc = newDoc("internship", "guidelines", defaultDetails("internship", "pu"));
    Object.assign(doc.details, { role: "Web Developer", organization: "Acme Infosys", mentor: "Mr. Sample Mentor" });
    doc.details.students = [{ ...newStudent(), name: "Sita Rai", regNo: "2021-1-53-0431", rollNo: "21530123" }];
    edit?.(doc);
    return unzip(new Uint8Array(await (await documentDocxBlob(doc, new Map())).arrayBuffer()));
  }

  test("prints the cover and both recommendations, and no letter of approval", async () => {
    const files = await internshipFiles();
    const document = files["word/document.xml"];
    expect(document).toContain("AN INTERNSHIP REPORT AS &quot;WEB DEVELOPER&quot; AT ACME INFOSYS");
    expect(document).toContain("Symbol No: 21530123");
    expect(document).toContain("Mentor&apos;s Recommendation");
    expect(document).toContain("Supervisor Recommendation");
    expect(document).not.toContain("Letter of Approval");
    expect(document).not.toContain("Ref. No");
    // The recommendations' titles are in a style the contents doesn't list.
    expect(document.match(/<w:pStyle w:val="UnlistedTitle"\/>/g)).toHaveLength(2);
    // Cover, recommendations, numbered front pages, body: four sections.
    expect(document.match(/<w:sectPr/g)).toHaveLength(4);
  });

  test("the lists of figures and tables share a page; captions keep the colon, counted across the report", async () => {
    const document = (await internshipFiles())["word/document.xml"];
    const figures = document.indexOf(">List of Figures<");
    const tables = document.indexOf(">List of Tables<");
    expect(figures).toBeGreaterThan(-1);
    expect(tables).toBeGreaterThan(figures);
    const between = document.slice(figures, tables);
    expect(between).not.toContain("w:pageBreakBefore");
    expect(document).toContain("Table 1: Organization&apos;s Contact Information");
    expect(document).toContain("Figure 1: Organization Hierarchy");
  });

  test("a week prints its lists as one-column tables, a point per row", async () => {
    const document = (
      await internshipFiles((doc) => {
        const week = doc.sections[2].children[1].children[0];
        Object.assign(week.blocks[0], { date: "2025-05-25", activities: "Built the login\nWrote tests" });
      })
    )["word/document.xml"];
    expect(document).toContain(">Responsibilities:<");
    expect(document).toContain(">2025-05-25<");
    expect(document).toContain(">Built the login<");
    expect(document).toContain(">Wrote tests<");
    expect(document).toContain(">Week 1<");
  });

  test("headings aren't bold, and page numbers sit at the right", async () => {
    const files = await internshipFiles();
    const heading1 = files["word/styles.xml"].match(/<w:style [^>]*w:styleId="Heading1"[\s\S]*?<\/w:style>/)![0];
    expect(heading1).not.toMatch(/<w:b\/>|<w:b w:val="true"\/>/);
    const footers = Object.entries(files)
      .filter(([name]) => /^word\/footer\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(footers.some((xml) => xml.includes('<w:jc w:val="right"/>'))).toBe(true);
  });
});

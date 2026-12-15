import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  Tab,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from "docx";
import { parseInline, parseReferences, parseText, plainText, type Run } from "./markup";
import { type Block, type Details, type ProjectDoc, studentNumbers } from "./model";
import { captionText, headingLabel, numberSections, type NumberedSection } from "./numbering";
import { figureSize, type ImageMap } from "./images";

/*
 * Builds the proposal as a Word file the way the Pokhara University BCA
 * guidelines ask for it: A4 with a wider binding margin, Times New Roman 12pt,
 * 1.5 line spacing, a cover page, an abstract and table of contents without
 * page numbers, then the body with numbers from 1. Headings use Word's real
 * heading styles so the table of contents field picks them up; the abstract
 * and contents titles deliberately don't, to stay out of it. Runs in the
 * browser, so nothing here may depend on Node.
 */

const FONT = { ascii: "Times New Roman", hAnsi: "Times New Roman", cs: "Times New Roman", eastAsia: "Times New Roman" };
const TEXT_WIDTH = 11906 - 2160 - 1440; // A4 minus left and right margins, in twips
const BODY = { line: 360, lineRule: LineRuleType.AUTO } as const;

const pageProperties = {
  page: {
    size: { width: 11906, height: 16838 },
    margin: { top: 1440, right: 1440, bottom: 1440, left: 2160, header: 720, footer: 720 },
  },
};

function headingStyle(id: string, name: string, size: number, before: number, after: number, outlineLevel: number) {
  return {
    id,
    name,
    basedOn: "Normal",
    next: "Normal",
    quickFormat: true,
    run: { font: FONT, size, bold: true, italics: false, color: "000000" },
    paragraph: {
      alignment: AlignmentType.LEFT,
      keepNext: true,
      keepLines: true,
      outlineLevel,
      spacing: { before, after },
    },
  };
}

function runs(items: Run[], base: { size?: number; italics?: boolean } = {}) {
  return items.map((run) => new TextRun({ text: run.text, bold: run.bold, italics: run.italic || base.italics, size: base.size }));
}

/** Text height of an A4 page with 1" top and bottom margins, in points. */
const pageTextHeight = 841.9 - 144;
const coverLineHeight = 20.7;

/**
 * The cover's groups (college, logo, university, title, submitted to, submitted
 * by, date) spread down the page like the approved covers: the room left over
 * is shared out as space before each group after the first.
 */
function coverChildren(details: Details, images: ImageMap) {
  type Line = { text: string; bold?: boolean; italics?: boolean; size?: number };
  const lines = (...items: Line[]) => items.filter((item) => item.text.trim());
  const logo = details.logoId ? images.get(details.logoId) : undefined;
  const logoHeight = Math.round(1.6 * 96);

  const students = details.students
    .filter((student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim())
    .flatMap((student) => lines({ text: student.name.toUpperCase() }, { text: studentNumbers(student.regNo, student.rollNo) }));
  const groups: (Line[] | "logo")[] = [
    lines({ text: details.college, bold: true, size: 32 }, { text: details.collegeAddress, bold: true }),
    ...(logo ? ["logo" as const] : []),
    lines({ text: "Affiliated To:", bold: true }, { text: details.university, bold: true, size: 32 }, { text: details.department }),
    lines({ text: details.documentLabel }, { text: details.title.trim() ? `"${plainText(details.title).trim()}"` : "", bold: true }),
    lines(
      { text: "Submitted To:", bold: true },
      { text: details.submittedTo },
      { text: details.fulfillment, italics: true },
      { text: details.degree },
    ),
    [{ text: "Submitted By:", bold: true }, ...students],
    lines({ text: details.date, bold: true }),
  ].filter((group) => group === "logo" || group.length > 0);

  const used =
    groups.reduce((sum, group) => sum + (group === "logo" ? logoHeight * 0.75 : group.length * coverLineHeight), 0) + coverLineHeight;
  // Points to twips (×20), at least one blank line's worth between groups.
  const gap = Math.max(240, Math.floor(((pageTextHeight - used) / Math.max(groups.length - 1, 1)) * 20));

  return groups.flatMap((group, index) => {
    const before = index === 0 ? 0 : gap;
    if (group === "logo") {
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before, after: 0, line: 240, lineRule: LineRuleType.AUTO },
          children: [
            new ImageRun({
              type: logo!.type,
              data: logo!.data,
              transformation: { width: Math.round((logoHeight * logo!.width) / Math.max(logo!.height, 1)), height: logoHeight },
            }),
          ],
        }),
      ];
    }
    return group.map(
      (line, at) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { ...BODY, before: at === 0 ? before : 0, after: 0 },
          children: [new TextRun({ text: line.text, bold: line.bold, italics: line.italics, size: line.size ?? 24 })],
        }),
    );
  });
}

function bodyParagraphs(text: string) {
  const out: Paragraph[] = [];
  for (const paragraph of parseText(text)) {
    if (paragraph.kind === "paragraph") {
      out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, children: runs(paragraph.runs) }));
    } else if (paragraph.kind === "bullets") {
      for (const item of paragraph.items) {
        out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, numbering: { reference: "pd-bullets", level: 0 }, children: runs(item) }));
      }
    } else {
      for (const item of paragraph.items) {
        out.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: 720, hanging: 360 },
            tabStops: [{ type: TabStopType.LEFT, position: 720 }],
            children: [new TextRun({ children: [item.marker, new Tab()] }), ...runs(item.runs)],
          }),
        );
      }
    }
  }
  return out;
}

function caption(text: string, keepNext = false) {
  return new Paragraph({ style: "Caption", keepNext, children: [new TextRun(text)] });
}

const cellFont = { font: FONT, size: 24 };
const border = { style: BorderStyle.SINGLE, size: 4, color: "000000" };

function tableBlock(rows: string[][], captionLabel: string) {
  const columns = Math.max(...rows.map((row) => row.length), 1);
  const columnWidth = Math.floor(TEXT_WIDTH / columns);
  return [
    caption(captionLabel, true),
    new Table({
      width: { size: TEXT_WIDTH, type: WidthType.DXA },
      columnWidths: Array.from({ length: columns }, () => columnWidth),
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows: rows.map(
        (row, index) =>
          new TableRow({
            tableHeader: index === 0,
            cantSplit: true,
            children: Array.from({ length: columns }, (_, column) => {
              const text = row[column] ?? "";
              return new TableCell({
                width: { size: columnWidth, type: WidthType.DXA },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { line: 240, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
                    // The header row is bold throughout; other cells keep their own marks.
                    children: parseInline(text.replace(/\s*\n\s*/g, " ")).map(
                      (run) => new TextRun({ ...cellFont, text: run.text, bold: index === 0 || run.bold, italics: run.italic }),
                    ),
                  }),
                ],
              });
            }),
          }),
      ),
    }),
    // Keeps the next paragraph from sticking to the table.
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

function blockChildren(block: Block, captions: Map<string, string>, images: ImageMap): (Paragraph | Table)[] {
  if (block.type === "text") return bodyParagraphs(block.text);

  if (block.type === "figure") {
    const label = captions.get(block.id) ?? "Figure";
    const image = block.imageId ? images.get(block.imageId) : undefined;
    const captionParagraph = caption(captionText(label, block.caption));
    if (!image) {
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          children: [new TextRun({ text: `[Image for ${label} goes here]`, italics: true, color: "808080" })],
        }),
        captionParagraph,
      ];
    }
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        keepNext: true,
        spacing: { line: 240, lineRule: LineRuleType.AUTO },
        children: [new ImageRun({ type: image.type, data: image.data, transformation: figureSize(image, block.width) })],
      }),
      captionParagraph,
    ];
  }

  if (block.type === "table") {
    return tableBlock(block.rows, captionText(captions.get(block.id) ?? "Table", block.caption));
  }

  return parseReferences(block.text).map(
    (entry, index) =>
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 120 },
        children: [new TextRun(`[${index + 1}] `), ...runs(entry)],
      }),
  );
}

const headingLevels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];

function sectionChildren(sections: NumberedSection[], captions: Map<string, string>, images: ImageMap): (Paragraph | Table)[] {
  return sections.flatMap((section) => [
    new Paragraph({ heading: headingLevels[section.depth - 1], children: [new TextRun(headingLabel(section))] }),
    ...section.blocks.flatMap((block) => blockChildren(block, captions, images)),
    ...sectionChildren(section.children, captions, images),
  ]);
}

export function buildProposalDocument(doc: ProjectDoc, images: ImageMap): Document {
  const { sections, captions } = numberSections(doc.sections);
  const noPageNumbers = { default: new Footer({ children: [new Paragraph({ children: [] })] }) };

  return new Document({
    creator: "PaperTrail",
    title: plainText(doc.details.title).trim() || "Project proposal",
    features: { updateFields: true },
    numbering: {
      config: [
        {
          reference: "pd-bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 24, color: "000000" },
          paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { ...BODY, after: 160, before: 0 } },
        },
      },
      paragraphStyles: [
        headingStyle("Heading1", "heading 1", 32, 240, 120, 0),
        headingStyle("Heading2", "heading 2", 28, 200, 100, 1),
        headingStyle("Heading3", "heading 3", 24, 160, 80, 2),
        {
          id: "Caption",
          name: "Caption",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: FONT, size: 24, bold: true, italics: false, color: "000000" },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { line: 276, lineRule: LineRuleType.AUTO, before: 60, after: 200 } },
        },
      ],
    },
    sections: [
      { properties: pageProperties, children: coverChildren(doc.details, images) },
      {
        properties: pageProperties,
        footers: noPageNumbers,
        children: [
          new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 200 }, children: [new TextRun({ text: "Abstract", bold: true, size: 32 })] }),
          ...bodyParagraphs(doc.abstract),
          new Paragraph({
            pageBreakBefore: true,
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: "Table of Contents", bold: true, size: 32 })],
          }),
          new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-3" }),
        ],
      },
      {
        properties: { ...pageProperties, page: { ...pageProperties.page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 24 })],
              }),
            ],
          }),
        },
        children: sectionChildren(sections, captions, images),
      },
    ],
  });
}

export async function proposalDocxBlob(doc: ProjectDoc, images: ImageMap): Promise<Blob> {
  return Packer.toBlob(buildProposalDocument(doc, images));
}

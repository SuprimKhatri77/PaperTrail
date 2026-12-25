import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  ImageRun,
  LevelFormat,
  LineRuleType,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  StyleLevel,
  Tab,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlignTable,
  WidthType,
} from "docx";
import {
  type Paragraph as ParsedParagraph,
  parseInline,
  parseReferences,
  parseText,
  plainText,
  type Run,
} from "./markup";
import {
  type BulletStyle,
  bulletGlyphs,
  type DocListStyles,
  documentListStyle,
  isBullet,
  joinTouchingLists,
  levelMarker,
  levelStyle,
  listStart,
  listStylesOf,
} from "./list-style";
import { ganttRows, ganttUnitNames } from "./gantt";
import { drawingOf } from "./canvas";
import { diagramImageKey, drawUseCases, scaledSize } from "./use-case";
import {
  type Block,
  type Details,
  type DocKind,
  type Gantt,
  type ListStyle,
  ganttTextSize,
  type ProjectDoc,
  reportLike,
  studentNumbers,
  studentsInOrder,
  tableTextSize,
  weekLogPoints,
} from "./model";
import { captionList, captionText, headingLabel, numberDoc, type NumberedSection, startsPage } from "./numbering";
import {
  acceptanceRuns,
  acknowledgementSignature,
  approvalRuns,
  approvingSignatures,
  declarationRuns,
  declarationSignatures,
  evaluatedRuns,
  frontTitleOf,
  frontTitles,
  fulfillmentLines,
  hodSignature,
  internshipSupervisorSignature,
  letterHeading,
  mentorRecommendationRuns,
  mentorSignature,
  parseAbbreviations,
  proposalHasAbstract,
  recommendationRuns,
  recommendingSignature,
  reportFrontPages,
  supervisorLogNames,
  supervisorLogSignatures,
  supervisorRecommendationRuns,
  supervisorSignature,
  unnumberedFrontPages,
  weekLogNames,
  type FixedRun,
  type FrontPage,
  type Signature,
} from "./report-pages";
import { figureSize, type ImageMap } from "./images";
import { coverLogoId } from "./logos";
import { type Layout, layoutOf, textWidthInches, universityOf } from "./universities";

/*
 * Builds the proposal as a Word file the way its format's guidelines ask for
 * it (universities.ts): A4 with a wider binding margin, Times New Roman 12pt,
 * 1.5 line spacing, a cover page, an abstract (when the format has one) and
 * the table of contents without page numbers, then the body with numbers
 * from 1. Headings use Word's real
 * heading styles so the table of contents field picks them up; the abstract
 * and contents titles deliberately don't, to stay out of it. The report
 * (buildReportDocument, below) prints the same pages as its HTML preview:
 * the cover, front pages numbered i, ii, … (the letter of approval in a
 * section of its own), then the chapters numbered from 1.
 * Runs in the browser, so nothing here may depend on Node.
 */

const FONT = {
  ascii: "Times New Roman",
  hAnsi: "Times New Roman",
  cs: "Times New Roman",
  eastAsia: "Times New Roman",
};
const BODY = { line: 360, lineRule: LineRuleType.AUTO } as const;

/** The page's left (binding) margin and the text's width between the margins, in twips: its format's (universities.ts). */
function pageOf(details: Details, kind: DocKind) {
  const left = Math.round(layoutOf(details, kind).leftMargin * 1440);
  return { left, textWidth: 11906 - left - 1440 };
}

/** A4 with 1" margins, the left one as wide as the format has it. */
function pagePropertiesOf(details: Details, kind: DocKind) {
  return {
    page: {
      size: { width: 11906, height: 16838 },
      margin: {
        top: 1440,
        right: 1440,
        bottom: 1440,
        left: pageOf(details, kind).left,
        header: 720,
        footer: 720,
      },
    },
  };
}

function headingStyle(
  id: string,
  name: string,
  size: number,
  before: number,
  after: number,
  /** Undefined for a heading kept out of the contents. */
  outlineLevel: number | undefined,
  centred = false,
  bold = true,
) {
  return {
    id,
    name,
    basedOn: "Normal",
    next: "Normal",
    quickFormat: true,
    run: { font: FONT, size, bold, italics: false, color: "000000" },
    paragraph: {
      alignment: centred ? AlignmentType.CENTER : AlignmentType.LEFT,
      keepNext: true,
      keepLines: true,
      ...(outlineLevel === undefined ? {} : { outlineLevel }),
      spacing: { before, after },
    },
  };
}

/** Placeholders for details not filled in yet (`blank`) print grey. */
function runs(items: (Run | FixedRun)[], base: { size?: number; italics?: boolean } = {}) {
  return items.map(
    (run) =>
      new TextRun({
        text: run.text,
        bold: run.bold,
        italics: run.italic || base.italics,
        size: base.size,
        color: "blank" in run && run.blank ? "8A8A8A" : undefined,
      }),
  );
}

/** Text height of an A4 page with 1" top and bottom margins, in points. */
const pageTextHeight = 841.9 - 144;
const coverLineHeight = 20.7;

type CoverLine = {
  text: string;
  bold?: boolean;
  italics?: boolean;
  size?: number;
};
type CoverImage = NonNullable<ReturnType<ImageMap["get"]>>;
const coverLines = (...items: CoverLine[]) => items.filter((item) => item.text.trim());

/**
 * The cover's groups (college, logo, university, title, …, date) spread down
 * the page like the approved covers: the room left over is shared out as
 * space before each group after the first.
 */
function spreadCover(groups: (CoverLine[] | "logo")[], logo: CoverImage | undefined, logoHeight: number) {
  const used =
    groups.reduce((sum, group) => sum + (group === "logo" ? logoHeight * 0.75 : group.length * coverLineHeight), 0) +
    coverLineHeight;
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
              transformation: {
                width: Math.round((logoHeight * logo!.width) / Math.max(logo!.height, 1)),
                height: logoHeight,
              },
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
          children: [
            new TextRun({
              text: line.text,
              bold: line.bold,
              italics: line.italics,
              size: line.size ?? 24,
            }),
          ],
        }),
    );
  });
}

function coverChildren(details: Details, images: ImageMap) {
  const lines = coverLines;
  type Line = CoverLine;
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  const logoHeight = Math.round(1.6 * 96);

  const students = studentsInOrder(details.students)
    .filter((student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim())
    .flatMap((student) =>
      lines(
        { text: student.name.toUpperCase() },
        { text: studentNumbers(universityOf(details).short, student.regNo, student.rollNo) },
      ),
    );
  const groups: (Line[] | "logo")[] = [
    lines({ text: details.college, bold: true, size: 32 }, { text: details.collegeAddress, bold: true }),
    ...(logo ? ["logo" as const] : []),
    lines(
      { text: "Affiliated To:", bold: true },
      { text: universityOf(details).name, bold: true, size: 32 },
      { text: details.department },
    ),
    lines(
      { text: details.documentLabel },
      {
        text: details.title.trim() ? `"${plainText(details.title).trim()}"` : "",
        bold: true,
      },
    ),
    lines(
      { text: "Submitted To:", bold: true },
      { text: details.submittedTo },
      { text: details.fulfillment, italics: true },
      { text: details.degree },
    ),
    [{ text: "Submitted By:", bold: true }, ...students],
    lines({ text: details.date, bold: true }),
  ].filter((group) => group === "logo" || group.length > 0);

  return spreadCover(groups, logo, logoHeight);
}

/** Where a list's text starts, in twips: 0.5" at the first level, 0.3" more for each level below. */
const listIndent = (depth: number) => 720 + depth * 432;

/** Paragraphs and lists, every list in the document's list style (`style`), `depth` lists down. */
function listParagraphs(paragraphs: ParsedParagraph[], style: ListStyle, depth: number): Paragraph[] {
  return joinTouchingLists(paragraphs).flatMap((paragraph) => {
    if (paragraph.kind === "paragraph") {
      // Inside a list item: under the item's text, no marker.
      const indent = depth > 0 ? { left: listIndent(depth - 1) } : undefined;
      return [new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent, children: runs(paragraph.runs) })];
    }
    const level = levelStyle(style, depth);
    const start = listStart(paragraph);
    return paragraph.items.flatMap((item, index) => {
      // Bullets are Word's own list (Enter in Word carries on the list); numbers are typed out, as the student's were.
      const first = isBullet(level)
        ? new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            numbering: { reference: `pd-bullet-${level}`, level: Math.min(depth, bulletLevels - 1) },
            children: runs(item.runs),
          })
        : new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: listIndent(depth), hanging: 432 },
            tabStops: [{ type: TabStopType.LEFT, position: listIndent(depth) }],
            children: [new TextRun({ children: [levelMarker(level, index, start), new Tab()] }), ...runs(item.runs)],
          });
      return [first, ...listParagraphs(item.children, style, depth + 1)];
    });
  });
}

function bodyParagraphs(text: string, style: ListStyle) {
  return listParagraphs(parseText(text), style, 0);
}

/** The proposal has one caption style; the report keeps figure and table captions apart so the two lists can pick each up. */
const captionStyles: Record<DocKind, { figure: string; table: string }> = {
  proposal: { figure: "Caption", table: "Caption" },
  report: { figure: "FigureCaption", table: "TableCaption" },
  internship: { figure: "FigureCaption", table: "TableCaption" },
};

function caption(text: string, style: string, keepNext = false) {
  return new Paragraph({ style, keepNext, children: [new TextRun(text)] });
}

/** Half-points, as Word counts a font's size. */
const halfPoints = (points: number) => points * 2;
const border = { style: BorderStyle.SINGLE, size: 4, color: "000000" };

/**
 * A table under its caption (none for the supervisor log). The report's
 * cells have Word's usual space under their text, as the approved report's.
 */
function tableBlock(
  rows: string[][],
  captioned: { label: string; style: string } | null,
  kind: DocKind,
  textWidth: number,
  textSize = tableTextSize,
) {
  const spacing = reportLike(kind)
    ? { line: 276, lineRule: LineRuleType.AUTO, before: 0, after: 160 }
    : { line: 240, lineRule: LineRuleType.AUTO, before: 0, after: 0 };
  const columns = Math.max(...rows.map((row) => row.length), 1);
  const columnWidth = Math.floor(textWidth / columns);
  return [
    ...(captioned ? [caption(captioned.label, captioned.style, true)] : []),
    new Table({
      width: { size: textWidth, type: WidthType.DXA },
      columnWidths: Array.from({ length: columns }, () => columnWidth),
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      borders: {
        top: border,
        bottom: border,
        left: border,
        right: border,
        insideHorizontal: border,
        insideVertical: border,
      },
      rows: rows.map(
        (row, index) =>
          new TableRow({
            tableHeader: index === 0,
            cantSplit: true,
            // Empty rows (a log filled in by hand) keep a line's height: 20pt at the body's 12pt, less for smaller text.
            height: { value: Math.round((400 * textSize) / tableTextSize), rule: HeightRule.ATLEAST },
            children: Array.from({ length: columns }, (_, column) => {
              const text = row[column] ?? "";
              return new TableCell({
                width: { size: columnWidth, type: WidthType.DXA },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing,
                    // The header row is bold throughout; other cells keep their own marks.
                    children: parseInline(text.replace(/\s*\n\s*/g, " ")).map(
                      (run) =>
                        new TextRun({
                          font: FONT,
                          size: halfPoints(textSize),
                          text: run.text,
                          bold: index === 0 || run.bold,
                          italics: run.italic,
                        }),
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

/**
 * A Gantt chart as Word table, like the pages draw it: the task names, then a
 * column per week with the weeks each runs in shaded. Every row keeps with
 * the next, so the chart stays on one page with its caption.
 */
function ganttTable(gantt: Gantt, textWidth: number, textSize = ganttTextSize) {
  const nameWidth = Math.round(textWidth * 0.34);
  const periodWidth = Math.floor((textWidth - nameWidth) / gantt.periods);
  const periods = Array.from({ length: gantt.periods }, (_, index) => index + 1);
  const cell = (
    text: string,
    width: number,
    options: {
      bold?: boolean;
      indent?: boolean;
      center?: boolean;
      fill?: string;
      columnSpan?: number;
      rowSpan?: number;
    } = {},
  ) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      columnSpan: options.columnSpan,
      rowSpan: options.rowSpan,
      verticalAlign: VerticalAlignTable.CENTER,
      shading: options.fill ? { fill: options.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
      margins: { left: options.center ? 0 : 80, right: options.center ? 0 : 80 },
      children: [
        new Paragraph({
          alignment: options.center ? AlignmentType.CENTER : AlignmentType.LEFT,
          keepNext: true,
          indent: options.indent ? { left: 200 } : undefined,
          spacing: { line: 240, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
          children: text ? [new TextRun({ font: FONT, size: halfPoints(textSize), text, bold: options.bold })] : [],
        }),
      ],
    });
  return new Table({
    width: { size: nameWidth + periodWidth * gantt.periods, type: WidthType.DXA },
    columnWidths: [nameWidth, ...periods.map(() => periodWidth)],
    margins: { top: 30, bottom: 30 },
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border,
    },
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          cell("Task", nameWidth, { bold: true, rowSpan: 2 }),
          cell(ganttUnitNames[gantt.unit].plural, periodWidth * gantt.periods, {
            bold: true,
            center: true,
            columnSpan: gantt.periods,
          }),
        ],
      }),
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: periods.map((period) => cell(String(period), periodWidth, { bold: true, center: true })),
      }),
      ...ganttRows(gantt).map(
        (row) =>
          new TableRow({
            cantSplit: true,
            children: [
              cell(row.task.name, nameWidth, { bold: !row.step, indent: row.step }),
              ...periods.map((period) =>
                cell("", periodWidth, {
                  center: true,
                  fill: period >= row.start && period <= row.end ? row.fill : undefined,
                }),
              ),
            ],
          }),
      ),
    ],
  });
}

/** Grey italic text where a figure's picture goes. */
function placeholderParagraph(text: string) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    children: [new TextRun({ text, italics: true, color: "808080" })],
  });
}

function blockChildren(
  block: Block,
  captions: Map<string, string>,
  images: ImageMap,
  kind: DocKind,
  style: ListStyle,
  details: Details,
): (Paragraph | Table)[] {
  const { title } = details;
  const { textWidth } = pageOf(details, kind);
  if (block.type === "text") return bodyParagraphs(block.text, style);

  if (block.type === "figure") {
    const label = captions.get(block.id) ?? "Figure";
    const image = block.imageId ? images.get(block.imageId) : undefined;
    const captionParagraph = caption(captionText(label, block.caption, kind), captionStyles[kind].figure);
    if (block.gantt) return [ganttTable(block.gantt, textWidth, block.textSize), captionParagraph];
    const drawing = drawingOf(block);
    if (drawing) {
      // Only the PNG the browser drew of it: the canvas's fonts are inside its SVG, and Word wouldn't use them.
      const picture = images.get(diagramImageKey(block.id));
      if (picture) {
        return [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { line: 240, lineRule: LineRuleType.AUTO },
            children: [
              new ImageRun({
                type: picture.type,
                data: picture.data,
                transformation: scaledSize(drawing, block.scale),
              }),
            ],
          }),
          captionParagraph,
        ];
      }
      return [placeholderParagraph(`[Diagram for ${label} goes here]`), captionParagraph];
    }
    if (block.diagram?.kind === "useCase") {
      // The drawing as SVG, with the PNG the browser drew of it for Word versions that don't show SVG.
      const drawn = drawUseCases(block.diagram, title, block.scale);
      const fallback = images.get(diagramImageKey(block.id));
      if (fallback) {
        return [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { line: 240, lineRule: LineRuleType.AUTO },
            children: [
              new ImageRun({
                type: "svg",
                data: new TextEncoder().encode(drawn.svg),
                fallback: { type: fallback.type, data: fallback.data },
                transformation: { width: drawn.width, height: drawn.height },
              }),
            ],
          }),
          captionParagraph,
        ];
      }
      // No picture of it (the browser couldn't draw one): say so where it goes, rather than print the old image.
      return [placeholderParagraph(`[Diagram for ${label} goes here]`), captionParagraph];
    }
    if (!image) {
      return [placeholderParagraph(`[Image for ${label} goes here]`), captionParagraph];
    }
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        keepNext: true,
        spacing: { line: 240, lineRule: LineRuleType.AUTO },
        children: [
          new ImageRun({
            type: image.type,
            data: image.data,
            transformation: figureSize(image, block.width, textWidthInches(layoutOf(details, kind))),
          }),
        ],
      }),
      captionParagraph,
    ];
  }

  if (block.type === "table") {
    return tableBlock(
      block.rows,
      {
        label: captionText(captions.get(block.id) ?? "Table", block.caption, kind),
        style: captionStyles[kind].table,
      },
      kind,
      textWidth,
      block.textSize,
    );
  }

  if (block.type === "supervisorLog") {
    return [
      ...supervisorLogNames(details).map((line) => new Paragraph({ spacing: { after: 120 }, children: runs(line) })),
      ...tableBlock(block.rows, null, kind, textWidth),
      signatureGrid(supervisorLogSignatures(details), textWidth),
    ];
  }

  if (block.type === "weekLog") return weekLogChildren(block, details, textWidth);

  return parseReferences(block.text).map(
    (entry, index) =>
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        // The report's are set in 0.24" with less between them, as the approved report's.
        ...(reportLike(kind) ? { indent: { left: 346 }, spacing: { after: 76 } } : { spacing: { after: 120 } }),
        children: [new TextRun(`[${index + 1}] `), ...runs(entry)],
      }),
  );
}

/** The weekly log's three lists, as the sample heads them. */
const weekLogLists = [
  ["responsibilities", "Responsibilities"],
  ["activities", "Activities"],
  ["observations", "Observations"],
] as const;

/** A week of the internship's log: the names and the date, then each list as a one-column table, a point per row. */
function weekLogChildren(block: Extract<Block, { type: "weekLog" }>, details: Details, textWidth: number) {
  const date = block.date.trim();
  const names: FixedRun[][] = [
    ...weekLogNames(details),
    [
      { text: "Date: ", bold: true, italic: false },
      date ? { text: date, bold: false, italic: false } : { text: "[Date]", bold: false, italic: false, blank: true },
    ],
  ];
  const cellParagraph = (children: TextRun[]) =>
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: 276, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
      children,
    });
  return [
    ...names.map((line) => new Paragraph({ spacing: { after: 80 }, children: runs(line) })),
    ...weekLogLists.flatMap(([key, label]) => {
      const points = weekLogPoints(block[key]);
      const rows = points.length
        ? points.map((point) => cellParagraph([new TextRun("•\t"), ...runs(parseInline(point))]))
        : [cellParagraph([new TextRun({ text: `[${label}, a point per line]`, color: "8A8A8A" })])];
      return [
        new Paragraph({
          keepNext: true,
          spacing: { before: 200, after: 80 },
          children: [new TextRun({ text: `${label}:`, bold: true })],
        }),
        new Table({
          width: { size: textWidth, type: WidthType.DXA },
          columnWidths: [textWidth],
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border },
          rows: rows.map(
            (paragraph) =>
              new TableRow({
                cantSplit: true,
                children: [new TableCell({ width: { size: textWidth, type: WidthType.DXA }, children: [paragraph] })],
              }),
          ),
        }),
      ];
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

const headingLevels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
/** The styles of the report's headings under an unnumbered part (the appendix's pages): out of the contents. */
const appendixHeadings = ["AppendixHeading2", "AppendixHeading3"];

function sectionChildren(
  sections: NumberedSection[],
  captions: Map<string, string>,
  images: ImageMap,
  kind: DocKind,
  lists: DocListStyles,
  details: Details,
): (Paragraph | Table)[] {
  return sections.flatMap((section) => [
    new Paragraph({
      ...(kind === "report" && section.depth > 1 && !section.number
        ? { style: appendixHeadings[Math.min(section.depth, 3) - 2] }
        : { heading: headingLevels[section.depth - 1] }),
      pageBreakBefore: startsPage(section, kind),
      // The supervisor log's title is centred on its page, like the approved report's.
      ...(section.blocks.some((block) => block.type === "supervisorLog") ? { alignment: AlignmentType.CENTER } : {}),
      children: [new TextRun(headingLabel(section, kind, details.university))],
    }),
    ...section.blocks.flatMap((block) =>
      blockChildren(
        block,
        captions,
        images,
        kind,
        lists.objectivesIds.has(section.id) ? lists.objectives : lists.document,
        details,
      ),
    ),
    ...sectionChildren(section.children, captions, images, kind, lists, details),
  ]);
}

function pageNumberFooter(layout?: Layout) {
  return {
    default: new Footer({
      children: [
        new Paragraph({
          alignment: layout?.pageNumberSide === "right" ? AlignmentType.RIGHT : AlignmentType.CENTER,
          children: [
            new TextRun({
              children: [PageNumber.CURRENT],
              font: FONT,
              size: 24,
            }),
          ],
        }),
      ],
    }),
  };
}

/** Word's nine list levels. */
const bulletLevels = 9;

/** A bullet list over Word's nine levels, indented by level; `glyph` for every level, or Word's own •, o, ▪ cycle. */
function bulletList(reference: string, glyph?: string) {
  return {
    reference,
    levels: Array.from({ length: bulletLevels }, (_, level) => ({
      level,
      format: LevelFormat.BULLET,
      text: glyph ?? ["•", "o", "▪"][level % 3],
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: listIndent(level), hanging: 360 } } },
    })),
  };
}

/**
 * "pd-bullets" for the List of Abbreviations; one list per bullet glyph for the body, since the document's list style
 * decides which glyph a level shows (a numbered style's third level is •, a bulleted one's is ▪).
 */
const bulletNumbering = {
  config: [
    bulletList("pd-bullets"),
    ...(Object.entries(bulletGlyphs) as [BulletStyle, string][]).map(([level, glyph]) =>
      bulletList(`pd-bullet-${level}`, glyph),
    ),
  ],
};

/** What a Word file can carry beyond the draft: `stamp`, a red line in every page's header (staging's files). */
export type DocxOptions = { stamp?: string };

/** The sections with `stamp` in each one's header, so no page goes without it. */
function stamped<T extends object>(sections: T[], stamp: string | undefined): T[] {
  if (!stamp) return sections;
  return sections.map((section) => ({
    ...section,
    headers: {
      default: new Header({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: stamp, bold: true, color: "C00000", size: 28 })],
          }),
        ],
      }),
    },
  }));
}

export function buildProposalDocument(doc: ProjectDoc, images: ImageMap, options: DocxOptions = {}): Document {
  const { sections, captions } = numberDoc(doc);
  const lists = listStylesOf(doc);
  const pageProperties = pagePropertiesOf(doc.details, "proposal");
  const noPageNumbers = {
    default: new Footer({ children: [new Paragraph({ children: [] })] }),
  };

  return new Document({
    creator: "Hernehoraa",
    title: plainText(doc.details.title).trim() || "Project proposal",
    features: { updateFields: true },
    numbering: bulletNumbering,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 24, color: "000000" },
          paragraph: {
            alignment: AlignmentType.JUSTIFIED,
            spacing: { ...BODY, after: 160, before: 0 },
          },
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
          run: {
            font: FONT,
            size: 24,
            bold: true,
            italics: false,
            color: "000000",
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: {
              line: 276,
              lineRule: LineRuleType.AUTO,
              before: 60,
              after: 200,
            },
          },
        },
      ],
    },
    sections: stamped(
      [
        {
          properties: pageProperties,
          children:
            universityOf(doc.details).layout.pages === "tribhuvan"
              ? tribhuvanCoverChildren(doc.details, images)
              : coverChildren(doc.details, images),
        },
        {
          properties: pageProperties,
          footers: noPageNumbers,
          children: [
            ...(proposalHasAbstract(doc)
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 200 },
                    children: [new TextRun({ text: "Abstract", bold: true, size: 32 })],
                  }),
                  ...bodyParagraphs(doc.abstract, lists.document),
                ]
              : []),
            new Paragraph({
              pageBreakBefore: proposalHasAbstract(doc),
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: "Table of Contents", bold: true, size: 32 })],
            }),
            new TableOfContents("Table of Contents", {
              hyperlink: true,
              headingStyleRange: "1-3",
            }),
          ],
        },
        {
          properties: {
            ...pageProperties,
            page: {
              ...pageProperties.page,
              pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
            },
          },
          footers: pageNumberFooter(),
          children: sectionChildren(sections, captions, images, "proposal", lists, doc.details),
        },
      ],
      options.stamp,
    ),
  });
}

export async function proposalDocxBlob(doc: ProjectDoc, images: ImageMap): Promise<Blob> {
  return Packer.toBlob(buildProposalDocument(doc, images));
}

/* ---- The report ---- */

const A4_WIDTH = 11906;
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = {
  top: noBorder,
  bottom: noBorder,
  left: noBorder,
  right: noBorder,
  insideHorizontal: noBorder,
  insideVertical: noBorder,
};

/** The report's cover: the groups of the preview, spread down the page. */
function reportCoverChildren(details: Details, images: ImageMap) {
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  const title = plainText(details.title).trim();
  const students = studentsInOrder(details.students)
    .filter((student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim())
    .flatMap((student) =>
      coverLines(
        { text: student.name.toUpperCase(), bold: true },
        { text: studentNumbers(universityOf(details).short, student.regNo, student.rollNo) },
      ),
    );
  const groups: (CoverLine[] | "logo")[] = [
    coverLines(
      { text: universityOf(details).name.toUpperCase(), bold: true, size: 32 },
      { text: details.faculty, bold: true, size: 28 },
      { text: details.college, bold: true, size: 28 },
    ),
    ...(logo ? ["logo" as const] : []),
    coverLines(
      { text: title ? `"${title}"` : "", bold: true, italics: true },
      ...fulfillmentLines(details.fulfillment).map((text) => ({ text })),
      { text: details.degree, bold: true },
    ),
    [{ text: "Submitted By:" }, ...students],
    details.supervisor.trim()
      ? coverLines(
          { text: "Under the Supervision of" },
          { text: details.supervisor, bold: true },
          { text: details.supervisorDepartment },
        )
      : [],
    coverLines({ text: details.date }),
  ].filter((group) => group === "logo" || group.length > 0);
  // About 1.05 in tall, like the approved report's.
  return spreadCover(groups, logo, 101);
}

/** Tribhuvan University's cover: the groups of the preview (html.ts), spread down the page. */
function tribhuvanCoverChildren(details: Details, images: ImageMap) {
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  const title = plainText(details.title).trim();
  const students = studentsInOrder(details.students)
    .filter((student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim())
    .flatMap((student) =>
      coverLines(
        { text: student.name.toUpperCase(), bold: true },
        { text: studentNumbers(universityOf(details).short, student.regNo, student.rollNo) },
      ),
    );
  const groups: (CoverLine[] | "logo")[] = [
    coverLines(
      { text: universityOf(details).name.toUpperCase(), bold: true, size: 32 },
      { text: details.faculty, bold: true, size: 28 },
    ),
    ...(logo ? ["logo" as const] : []),
    coverLines({ text: title.toUpperCase(), bold: true, size: 32 }, { text: details.documentLabel, bold: true }),
    coverLines(
      { text: "Submitted to" },
      { text: details.department, bold: true },
      { text: details.college, bold: true },
      { text: details.collegeAddress },
    ),
    coverLines({ text: details.fulfillment, italics: true }, { text: details.degree, bold: true }),
    [{ text: "Submitted by" }, ...students],
    coverLines({ text: details.date }),
    details.supervisor.trim()
      ? coverLines({ text: "Under the Supervision of" }, { text: details.supervisor, bold: true })
      : [],
  ].filter((group) => group === "logo" || group.length > 0);
  return spreadCover(groups, logo, 101);
}

/** Pokhara University's internship report cover: the groups of the preview (html.ts), spread down the page. */
function internshipCoverChildren(details: Details, images: ImageMap) {
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  const [student] = studentsInOrder(details.students).filter(
    (item) => item.name.trim() || item.regNo.trim() || item.rollNo.trim(),
  );
  const filled = (text: string, label: string) => text.trim().toUpperCase() || `[${label.toUpperCase()}]`;
  const groups: (CoverLine[] | "logo")[] = [
    coverLines({
      text: `AN INTERNSHIP REPORT AS "${filled(details.role, "Role")}" AT ${filled(details.organization, "Organization")}`,
      bold: true,
      size: 32,
    }),
    ...(logo ? ["logo" as const] : []),
    [
      { text: "Submitted to:", size: 28 },
      ...coverLines(
        { text: universityOf(details).name, size: 28 },
        { text: details.faculty, size: 28 },
        { text: details.college, size: 28 },
      ),
    ],
    [
      { text: "Submitted by:", size: 28 },
      ...coverLines(
        { text: student?.name ?? "", size: 28 },
        { text: student?.regNo.trim() ? `Reg. No. : ${student.regNo.trim()}` : "" },
        { text: student?.rollNo.trim() ? `Symbol No: ${student.rollNo.trim()}` : "" },
      ),
    ],
    coverLines(
      { text: details.documentLabel, bold: true },
      { text: details.fulfillment },
      { text: details.degree, bold: true },
    ),
    coverLines({ text: details.place }, { text: details.date }),
  ].filter((group) => group === "logo" || group.length > 0);
  // About 1.4 in tall, as the sample's college logo.
  return spreadCover(groups, logo, 134);
}

/**
 * A front page's title: 16pt bold, centred, in a style of its own so the
 * contents can list it. It starts a new page, except on the letter of
 * approval, which is a section of its own (and has the letterhead above its title).
 */
function frontTitle(text: string, newPage = true, style = "FrontTitle") {
  return new Paragraph({
    style,
    pageBreakBefore: newPage,
    children: [new TextRun(text)],
  });
}

/** An underscore rule about `inches` wide at 12pt Times New Roman (an underscore is 6pt). */
function signatureRule(inches: number) {
  return "_".repeat(Math.round((inches * 72) / 6));
}

/** A signature: space to sign, the rule, then the lines under it. */
function signatureParagraphs(
  lines: Signature,
  options: {
    before: number;
    wide?: boolean;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  },
) {
  const alignment = options.align ?? AlignmentType.LEFT;
  return [
    new Paragraph({
      alignment,
      keepNext: true,
      spacing: { ...BODY, before: options.before, after: 0 },
      children: [new TextRun(signatureRule(options.wide ? 1.8 : 1.05))],
    }),
    ...lines.map(
      (line, index) =>
        new Paragraph({
          alignment,
          keepNext: index < lines.length - 1,
          spacing: { ...BODY, before: 0, after: 80 },
          children: runs([line]),
        }),
    ),
  ];
}

/**
 * Signatures two to a row, in a table without borders: as the supervisor log ends (the second column 3.53" in,
 * where the approved report's starts), or in two equal columns.
 */
function signatureGrid(signatures: Signature[], textWidth: number, even = false) {
  const first = even ? Math.floor(textWidth / 2) : 5083;
  const widths = [first, textWidth - first];
  const cell = (lines: Signature | undefined, column: number) =>
    new TableCell({
      width: { size: widths[column], type: WidthType.DXA },
      borders: noBorders,
      children: lines ? signatureParagraphs(lines, { before: 800, wide: true }) : [new Paragraph({ children: [] })],
    });
  const rows = Array.from({ length: Math.ceil(signatures.length / 2) }, (_, index) =>
    signatures.slice(index * 2, index * 2 + 2),
  );
  return new Table({
    width: { size: textWidth, type: WidthType.DXA },
    columnWidths: widths,
    borders: { ...noBorders, insideHorizontal: noBorder, insideVertical: noBorder },
    rows: rows.map((pair) => new TableRow({ cantSplit: true, children: [cell(pair[0], 0), cell(pair[1], 1)] })),
  });
}

const plainRun = (text: string): FixedRun => ({
  text,
  bold: false,
  italic: false,
});

function approvalChildren(doc: ProjectDoc, images: ImageMap) {
  const { details } = doc;
  const letterhead = details.letterheadId ? images.get(details.letterheadId) : undefined;
  // The page keeps the others' margins, so its title and number sit like theirs; the letterhead, text and signatures
  // reach out to 1" on the left (`out`), as the approved report's do. The letterhead spans 1" to 1" (6.27 in).
  const out = { left: -(pageOf(details, doc.kind).left - 1440) };
  const width = Math.round(6.27 * 96);
  const cellWidth = Math.floor((A4_WIDTH - 2880) / 2);
  const signatureCell = (lines: Signature) =>
    new TableCell({
      width: { size: cellWidth, type: WidthType.DXA },
      borders: {
        top: noBorder,
        bottom: noBorder,
        left: noBorder,
        right: noBorder,
      },
      children: signatureParagraphs(lines, { before: 1600, wide: true }),
    });

  return [
    ...(letterhead
      ? [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            indent: out,
            spacing: { line: 240, lineRule: LineRuleType.AUTO, after: 480 },
            children: [
              new ImageRun({
                type: letterhead.type,
                data: letterhead.data,
                transformation: {
                  width,
                  height: Math.round((width * letterhead.height) / Math.max(letterhead.width, 1)),
                },
              }),
            ],
          }),
        ]
      : []),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      indent: out,
      spacing: { after: 360 },
      children: [new TextRun({ text: "Ref. No ……………………", size: 22 })],
    }),
    frontTitle(frontTitles.approval, false),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: out,
      children: runs(approvalRuns(details)),
    }),
    new Table({
      indent: { size: out.left, type: WidthType.DXA },
      width: { size: A4_WIDTH - 2880, type: WidthType.DXA },
      columnWidths: [cellWidth, cellWidth],
      borders: noBorders,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [signatureCell(supervisorSignature(details, true)), signatureCell(hodSignature(details))],
        }),
      ],
    }),
    ...signatureParagraphs([plainRun("External Examiner")], {
      before: 2200,
      wide: true,
      align: AlignmentType.CENTER,
    }),
  ];
}

/** A Tribhuvan University letter: the university's, faculty's and college's names, its title, its text, then `signatures`. */
function letterChildren(details: Details, title: string, text: FixedRun[], newPage: boolean) {
  return [
    ...letterHeading(details).map(
      (run, index) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          pageBreakBefore: newPage && index === 0,
          spacing: { ...BODY, before: 0, after: index === 2 ? 480 : 0 },
          children: runs([run]),
        }),
    ),
    frontTitle(title, false),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, children: runs(text) }),
  ];
}

/** The list of abbreviations: each a bullet, the short form bold, the full form after it (as the approved report's). */
function abbreviationChildren(text: string) {
  return parseAbbreviations(text).map(
    (item) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        numbering: { reference: "pd-bullets", level: 0 },
        spacing: { ...BODY, after: 46 },
        children: [new TextRun({ text: item.short, bold: true }), new TextRun(`\u2002 ${item.full}`)],
      }),
  );
}

/** The style of a front page's title the contents leaves out (FrontTitle's look). */
const unlistedTitle = "UnlistedTitle";

/** The list of abbreviations as two columns without borders, the short forms on the left (as the internship sample's). */
function abbreviationColumnChildren(text: string, textWidth: number) {
  const items = parseAbbreviations(text);
  if (items.length === 0) return [];
  const widths = [2880, textWidth - 2880];
  const cell = (value: string, column: number) =>
    new TableCell({
      width: { size: widths[column], type: WidthType.DXA },
      borders: noBorders,
      children: [
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { ...BODY, after: 46 },
          children: [new TextRun(value)],
        }),
      ],
    });
  return [
    new Table({
      width: { size: textWidth, type: WidthType.DXA },
      columnWidths: widths,
      borders: noBorders,
      rows: items.map((item) => new TableRow({ cantSplit: true, children: [cell(item.short, 0), cell(item.full, 1)] })),
    }),
  ];
}

/**
 * The report's front pages in order: those printed without a number (the internship's recommendations), then the
 * numbered ones split in two around the letter of approval (a section of its own), when there is one.
 */
function frontChildren(doc: ProjectDoc, images: ImageMap, pages: FrontPage[]) {
  const { details } = doc;
  const layout = layoutOf(details, doc.kind);
  const titleOf = (name: FrontPage) => frontTitleOf(layout, name);
  const page = (title: string, ...body: (Paragraph | Table | TableOfContents)[]) => [frontTitle(title), ...body];
  // The lists of figures and tables on one page, where the format has them so and both are printed.
  const together = Boolean(layout.listsTogether) && pages.includes("figures") && pages.includes("tables");
  const recommendation = (name: FrontPage, text: FixedRun[], signature: Signature) => [
    frontTitle(titleOf(name), true, unlistedTitle),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, children: runs(text) }),
    ...signatureParagraphs(signature, { before: 2800, wide: true }),
  ];
  const bodyOf: Record<FrontPage, () => (Paragraph | Table | TableOfContents)[]> = {
    mentorRecommendation: () =>
      recommendation("mentorRecommendation", mentorRecommendationRuns(details), mentorSignature(details)),
    supervisorRecommendation: () =>
      recommendation(
        "supervisorRecommendation",
        supervisorRecommendationRuns(details),
        internshipSupervisorSignature(details),
      ),
    declaration: () => [
      ...page(
        titleOf("declaration"),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          children: runs(declarationRuns(details)),
        }),
        ...declarationSignatures(details).flatMap((lines) => signatureParagraphs(lines, { before: 1080 })),
      ),
    ],
    acceptance: () => [
      ...page(
        titleOf("acceptance"),
        ...acceptanceRuns(details).map(
          (paragraph) =>
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              children: runs(paragraph),
            }),
        ),
        ...signatureParagraphs(supervisorSignature(details, false), {
          before: 2800,
          wide: true,
        }),
      ),
    ],
    recommendation: () => [
      ...letterChildren(details, frontTitles.recommendation, recommendationRuns(details), true),
      ...signatureParagraphs(recommendingSignature(details), { before: 2800, wide: true }),
    ],
    approval: () =>
      universityOf(details).layout.pages === "tribhuvan"
        ? [
            // A section of its own (below), so it starts a page without a break.
            ...letterChildren(details, frontTitles.approval, evaluatedRuns(details), false),
            signatureGrid(approvingSignatures(details), pageOf(details, doc.kind).textWidth, true),
          ]
        : approvalChildren(doc, images),
    acknowledgement: () =>
      page(
        titleOf("acknowledgement"),
        ...bodyParagraphs(doc.acknowledgement, documentListStyle(doc)),
        // The internship sample signs it: the student's name and symbol number.
        ...(doc.kind === "internship"
          ? signatureParagraphs(acknowledgementSignature(details), { before: 1080, wide: true })
          : []),
      ),
    abstract: () => page(titleOf("abstract"), ...bodyParagraphs(doc.abstract, documentListStyle(doc))),
    abbreviations: () =>
      page(
        titleOf("abbreviations"),
        ...(layout.abbreviationColumns
          ? abbreviationColumnChildren(doc.abbreviations, pageOf(details, doc.kind).textWidth)
          : abbreviationChildren(doc.abbreviations)),
      ),
    figures: () => [
      ...page(titleOf("figures"), captionListField("Figure Caption")),
      // The tables' list under it, on the same page.
      ...(together
        ? [
            new Paragraph({ spacing: { after: 240 }, children: [] }),
            frontTitle(titleOf("tables"), false),
            captionListField("Table Caption"),
          ]
        : []),
    ],
    tables: () => (together ? [] : page(titleOf("tables"), captionListField("Table Caption"))),
    contents: () => [
      // Not the FrontTitle style: the contents doesn't list itself.
      new Paragraph({
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { after: 280 },
        children: [new TextRun({ text: titleOf("contents"), bold: !layout.plainHeadings, size: 32 })],
      }),
      new TableOfContents("Table of Contents", {
        hyperlink: true,
        headingStyleRange: "1-3",
        stylesWithLevels: [new StyleLevel("Front Title", 1)],
      }),
    ],
  };
  const collect = (list: FrontPage[]) => list.flatMap((name) => bodyOf[name]());
  const numbered = pages.filter((name) => !unnumberedFrontPages.includes(name));
  // No letter of approval (the internship report has none): all the numbered pages come before where it would be.
  const approvalAt = numbered.indexOf("approval");
  const before = approvalAt === -1 ? numbered : numbered.slice(0, approvalAt);
  const after = approvalAt === -1 ? [] : numbered.slice(approvalAt + 1);
  return {
    unnumbered: collect(pages.filter((name) => unnumberedFrontPages.includes(name))),
    before: collect(before),
    approval: approvalAt === -1 ? [] : bodyOf.approval(),
    after: collect(after),
  };
}

/** A list built by Word from the paragraphs in one style (every figure caption, or every table caption). */
function captionListField(styleName: string) {
  return new TableOfContents(styleName, {
    hyperlink: true,
    stylesWithLevels: [new StyleLevel(styleName, 1)],
  });
}

export function buildReportDocument(doc: ProjectDoc, images: ImageMap, options: DocxOptions = {}): Document {
  const { details } = doc;
  const { kind } = doc;
  const layout = layoutOf(details, kind);
  const { sections, captions } = numberDoc(doc);
  const lists = listStylesOf(doc);
  const figures = captionList(sections, captions, "figure", kind);
  const tables = captionList(sections, captions, "table", kind);
  const pages = reportFrontPages(doc, {
    figures: figures.length > 0,
    tables: tables.length > 0,
  });
  const front = frontChildren(doc, images, pages);
  const pageProperties = pagePropertiesOf(details, kind);

  const roman = { formatType: NumberFormat.LOWER_ROMAN };
  const frontPage = (margin: { top: number; right: number; bottom: number; left: number }, start?: number) => ({
    page: {
      size: pageProperties.page.size,
      margin: { ...margin, header: 720, footer: 720 },
      // Roman numbers start at i on the first front page and carry on through the letter of approval.
      pageNumbers: start ? { ...roman, start } : roman,
    },
  });
  const normalMargin = { top: 1440, right: 1440, bottom: 1440, left: pageOf(details, kind).left };
  const numbered = pageNumberFooter(layout);
  const unnumbered = { default: new Footer({ children: [new Paragraph({ children: [] })] }) };
  const headingWeight = !layout.plainHeadings;

  return new Document({
    creator: "Hernehoraa",
    title: plainText(details.title).trim() || "Project report",
    features: { updateFields: true },
    numbering: bulletNumbering,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 24, color: "000000" },
          paragraph: {
            alignment: AlignmentType.JUSTIFIED,
            spacing: { ...BODY, after: 160, before: 0 },
          },
        },
      },
      paragraphStyles: [
        headingStyle("Heading1", "heading 1", 32, 240, 120, 0, true, headingWeight),
        // A little more under them than the proposal's, as measured on the approved report.
        headingStyle("Heading2", "heading 2", 28, 200, 140, 1, false, headingWeight),
        headingStyle("Heading3", "heading 3", 24, 160, 120, 2, false, headingWeight),
        // The appendix's pages look like sections but stay out of the contents, which ends at APPENDIX.
        headingStyle(appendixHeadings[0], "Appendix Heading 2", 28, 200, 140, undefined, false, headingWeight),
        headingStyle(appendixHeadings[1], "Appendix Heading 3", 24, 160, 120, undefined, false, headingWeight),
        // A front page's title, and the same look for one the contents leaves out (the unnumbered pages').
        ...(["FrontTitle", unlistedTitle] as const).map((id) => ({
          id,
          name: id === "FrontTitle" ? "Front Title" : "Unlisted Title",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: FONT, size: 32, bold: headingWeight, color: "000000" },
          paragraph: {
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { before: 0, after: 280 },
          },
        })),
        ...(["FigureCaption", "TableCaption"] as const).map((id) => ({
          id,
          name: id === "FigureCaption" ? "Figure Caption" : "Table Caption",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: {
            font: FONT,
            size: 24,
            bold: layout.reportCaptions === "bold",
            italics: layout.reportCaptions === "italic",
            color: "000000",
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: {
              line: 360,
              lineRule: LineRuleType.AUTO,
              before: 60,
              after: 200,
            },
          },
        })),
      ],
    },
    sections: stamped(
      [
        {
          properties: pageProperties,
          footers: {
            default: new Footer({ children: [new Paragraph({ children: [] })] }),
          },
          children:
            layout.pages === "internship"
              ? internshipCoverChildren(details, images)
              : layout.pages === "tribhuvan"
                ? tribhuvanCoverChildren(details, images)
                : reportCoverChildren(details, images),
        },
        // The pages before the numbered ones (the internship's recommendations): no number in the footer.
        ...(front.unnumbered.length
          ? [
              {
                properties: {
                  page: { size: pageProperties.page.size, margin: { ...normalMargin, header: 720, footer: 720 } },
                },
                footers: unnumbered,
                children: front.unnumbered,
              },
            ]
          : []),
        ...(front.before.length
          ? [
              {
                properties: frontPage(normalMargin, 1),
                footers: numbered,
                children: front.before,
              },
            ]
          : []),
        // The letter of approval: the same margins, its letterhead and text reaching out into the left one.
        ...(front.approval.length
          ? [
              {
                properties: frontPage(normalMargin, front.before.length ? undefined : 1),
                footers: numbered,
                children: front.approval,
              },
            ]
          : []),
        ...(front.after.length
          ? [
              {
                properties: frontPage(normalMargin),
                footers: numbered,
                children: front.after,
              },
            ]
          : []),
        {
          properties: {
            ...pageProperties,
            page: {
              ...pageProperties.page,
              pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
            },
          },
          footers: numbered,
          children: sectionChildren(sections, captions, images, kind, lists, details),
        },
      ],
      options.stamp,
    ),
  });
}

export async function reportDocxBlob(doc: ProjectDoc, images: ImageMap): Promise<Blob> {
  return Packer.toBlob(buildReportDocument(doc, images));
}

/** The Word file for either kind of document, as the server builds it. */
export function buildDocument(doc: ProjectDoc, images: ImageMap, options: DocxOptions = {}): Document {
  return reportLike(doc.kind) ? buildReportDocument(doc, images, options) : buildProposalDocument(doc, images, options);
}

/** The Word file for either kind of document. */
export async function documentDocxBlob(doc: ProjectDoc, images: ImageMap): Promise<Blob> {
  return reportLike(doc.kind) ? reportDocxBlob(doc, images) : proposalDocxBlob(doc, images);
}

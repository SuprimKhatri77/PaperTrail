import PptxGenJS from "pptxgenjs";

import { figureDrawn } from "./canvas";
import { ganttRows, ganttUnitNames } from "./gantt";
import { mimeOf, type StoredImage } from "./images";
import { type Gantt, type ProjectDoc } from "./model";
import { plainText } from "./markup";
import {
  columnPointsSize,
  columnsOf,
  columnWidth,
  deckColors,
  figureOfSlide,
  fitInto,
  ganttSizes,
  hasPeople,
  kickerOf,
  peopleSize,
  pointsSize,
  quoteSize,
  type Slide,
  slideDesign,
  type SlideTheme,
  statSize,
} from "./slides";
import { diagramImageKey } from "./use-case";

/*
 * A deck as a PowerPoint file, built in the browser with pptxgenjs: the
 * defense slides (with the report's figures) or a presentation of the
 * student's own. Only the slides pages load this module, and only when the student downloads
 * (a dynamic import), so pptxgenjs stays out of every other page.
 * PowerPoint gets Arial, which every computer has: the site's IBM Plex is
 * rarely installed, and PowerPoint would swap it for something else.
 */

const font = "Arial";
const mono = "Courier New";
const { left, textWidth } = slideDesign;
type Colors = ReturnType<typeof deckColors>;

function base64(data: Uint8Array) {
  let binary = "";
  for (let index = 0; index < data.length; index += 0x8000) {
    binary += String.fromCharCode(...data.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/** The hairline frame and its crop marks. */
function frame(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors) {
  const { frame: inset, tick, width, height } = slideDesign;
  slide.addShape(pptx.ShapeType.rect, {
    x: inset,
    y: inset,
    w: width - inset * 2,
    h: height - inset * 2,
    line: { color: colors.line, width: 0.75 },
  });
  // An L across each corner, its arms on the outer side (as the page's Corners): `sx`, `sy` say which side.
  const ink = { color: colors.ink, width: 1 };
  for (const [x, y, sx, sy] of [
    [inset, inset, -1, -1],
    [width - inset, inset, 1, -1],
    [inset, height - inset, -1, 1],
    [width - inset, height - inset, 1, 1],
  ]) {
    slide.addShape(pptx.ShapeType.line, { x: x - tick / 2, y: y + (sy * tick) / 2, w: tick, h: 0, line: ink });
    slide.addShape(pptx.ShapeType.line, { x: x + (sx * tick) / 2, y: y - tick / 2, w: 0, h: tick, line: ink });
  }
}

/** The mono labels on top: the project's name on the left, the slide's number on the right. */
function labels(slide: PptxGenJS.Slide, colors: Colors, project: string, number: string) {
  const { label } = slideDesign;
  const style = { fontFace: mono, fontSize: label.size, color: colors.muted, valign: "middle" as const, margin: 0 };
  slide.addText(project, { ...style, x: left, y: label.y, w: textWidth - 1.5, h: label.h, fit: "shrink" });
  slide.addText(number, { ...style, x: left + textWidth - 1.5, y: label.y, w: 1.5, h: label.h, align: "right" });
}

function title(slide: PptxGenJS.Slide, colors: Colors, text: string) {
  const { title: box } = slideDesign;
  slide.addText(text, {
    x: left,
    y: box.y,
    w: textWidth,
    h: box.h,
    fontFace: font,
    fontSize: box.size,
    bold: true,
    color: colors.ink,
    valign: "bottom",
    margin: 0,
    fit: "shrink",
  });
}

/** Bulleted points in a box (the body, or a column), at `size` points. */
function points(
  slide: PptxGenJS.Slide,
  colors: Colors,
  items: string[],
  box: { x: number; y: number; w: number; h: number } = {
    x: left,
    y: slideDesign.body.y,
    w: textWidth,
    h: slideDesign.body.h,
  },
  size = pointsSize(items),
) {
  if (items.length === 0) return;
  slide.addText(
    items.map((text) => ({
      text,
      options: { bullet: { characterCode: "25A0", indent: size * 1.1 }, breakLine: true, paraSpaceAfter: size * 0.55 },
    })),
    {
      ...box,
      fontFace: font,
      fontSize: size,
      color: colors.soft,
      valign: "top",
      margin: 0,
      lineSpacingMultiple: 1.15,
    },
  );
}

/** Plain lines of text, one under the other. */
function lines(
  slide: PptxGenJS.Slide,
  items: string[],
  options: PptxGenJS.TextPropsOptions & { x: number; y: number; w: number; h: number },
) {
  if (items.length === 0) return;
  slide.addText(
    items.map((text) => ({ text, options: { breakLine: true } })),
    { fontFace: font, valign: "top", margin: 0, ...options },
  );
}

/** A note in the slide's body when its figure can't be shown (gone from the report, or not drawn). */
function missing(slide: PptxGenJS.Slide, colors: Colors, text: string) {
  const { body } = slideDesign;
  slide.addText(text, {
    x: left,
    y: body.y,
    w: textWidth,
    h: body.h,
    fontFace: font,
    fontSize: 16,
    color: colors.muted,
    align: "center",
    valign: "middle",
  });
}

/** The Gantt chart as a real table: the tasks, then a column per week with the weeks each runs in filled. */
function ganttTable(slide: PptxGenJS.Slide, colors: Colors, gantt: Gantt) {
  const { body } = slideDesign;
  const rows = ganttRows(gantt);
  const { rowH, size } = ganttSizes(rows.length);
  const nameW = textWidth * 0.3;
  const periodW = (textWidth - nameW) / gantt.periods;
  const border = { type: "solid" as const, pt: 0.5, color: colors.line };
  const cell = { fontFace: font, fontSize: size, color: colors.ink, border, valign: "middle" as const, margin: 0.03 };
  const header: PptxGenJS.TableRow = [
    { text: ganttUnitNames[gantt.unit].plural, options: { ...cell, bold: true } },
    ...Array.from({ length: gantt.periods }, (_, index) => ({
      text: String(index + 1),
      options: { ...cell, bold: true, align: "center" as const },
    })),
  ];
  const taskRows: PptxGenJS.TableRow[] = rows.map((row) => [
    {
      text: `${row.step ? "    " : ""}${plainText(row.task.name)}`,
      options: { ...cell, bold: !row.step },
    },
    ...Array.from({ length: gantt.periods }, (_, index) => {
      const period = index + 1;
      const filled = period >= row.start && period <= row.end;
      return { text: "", options: { ...cell, ...(filled ? { fill: { color: row.fill } } : {}) } };
    }),
  ]);
  slide.addTable([header, ...taskRows], {
    x: left,
    y: body.y,
    w: textWidth,
    colW: [nameW, ...Array.from({ length: gantt.periods }, () => periodW)],
    rowH,
  });
}

function figure(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide, report?: ReportSource): boolean {
  if (!report) {
    missing(slide, colors, "This figure is no longer in the report.");
    return false;
  }
  const { doc, images } = report;
  const block = figureOfSlide(doc, deckSlide);
  if (!block) {
    missing(slide, colors, "This figure is no longer in the report.");
    return false;
  }
  if (deckSlide.layout === "gantt") {
    if (!block.gantt) {
      missing(slide, colors, "This figure is no longer a Gantt chart in the report.");
      return false;
    }
    ganttTable(slide, colors, block.gantt);
    return true;
  }
  const key = figureDrawn(block) ? diagramImageKey(block.id) : block.imageId;
  const image = key ? images.get(key) : undefined;
  if (!image) {
    missing(slide, colors, "This figure couldn't be drawn here. Add its picture in PowerPoint.");
    return false;
  }
  const { body } = slideDesign;
  const box = { w: textWidth, h: body.h };
  const fit = fitInto(image.width, image.height, box);
  slide.addImage({
    data: `data:${mimeOf(image.type)};base64,${base64(image.data)}`,
    x: left + fit.x,
    y: body.y + fit.y,
    w: fit.w,
    h: fit.h,
  });
  return true;
}

/** The report a defense deck's figures come from: its images, plus a PNG of each drawn diagram (diagram-images.ts). */
export type ReportSource = { doc: ProjectDoc; images: ReadonlyMap<string, StoredImage> };

export type PptxOptions = {
  /** The small label on top of each content slide. */
  label: string;
  /** The file's title and author, as PowerPoint shows them in its properties. */
  title: string;
  author: string;
  /** What a title slide says above its title when it has no line of its own. */
  defaultKicker: string;
  /** A defense deck's report, for its figure and Gantt slides. */
  report?: ReportSource;
};

/** The title slide: the line above, the title on the highlight, the lines under it, Presented by / to. */
function coverSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide, defaultKicker: string) {
  const { cover } = slideDesign;
  const kicker = kickerOf(deckSlide, defaultKicker);
  if (kicker) {
    slide.addText(kicker, {
      x: left,
      y: cover.kicker.y,
      w: textWidth,
      h: cover.kicker.h,
      fontFace: mono,
      fontSize: cover.kicker.size,
      color: colors.muted,
      margin: 0,
      fit: "shrink",
    });
  }
  slide.addText([{ text: deckSlide.title, options: { highlight: colors.mark, color: colors.markInk } }], {
    x: left,
    y: cover.hero.y,
    w: textWidth,
    h: cover.hero.h,
    fontFace: font,
    fontSize: cover.hero.size,
    bold: true,
    color: colors.ink,
    valign: "top",
    margin: 0,
    fit: "shrink",
  });
  const people = hasPeople(deckSlide);
  lines(slide, deckSlide.points, {
    x: left,
    y: cover.lines.y,
    w: textWidth,
    h: people ? cover.lines.short : cover.lines.h,
    fontSize: cover.lines.size,
    color: colors.soft,
    lineSpacingMultiple: 1.35,
    fit: "shrink",
  });
  if (!people) return;
  const half = (textWidth - 0.6) / 2;
  const groups = [
    ["Presented by", deckSlide.by ?? [], left],
    ["Presented to", deckSlide.to ?? [], left + half + 0.6],
  ] as const;
  for (const [heading, names, x] of groups) {
    if (names.length === 0) continue;
    slide.addText(heading, {
      x,
      y: cover.people.y,
      w: half,
      h: cover.people.labelH,
      fontFace: mono,
      fontSize: cover.people.labelSize,
      color: colors.muted,
      valign: "middle",
      margin: 0,
    });
    lines(slide, names, {
      x,
      y: cover.people.y + cover.people.labelH + cover.people.gap,
      w: half,
      h: cover.people.h,
      fontSize: peopleSize(names.length),
      color: colors.ink,
      lineSpacingMultiple: 1.3,
      fit: "shrink",
    });
  }
}

function endSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  slide.addText([{ text: deckSlide.title, options: { highlight: colors.mark, color: colors.markInk } }], {
    x: left,
    y: 2.4,
    w: textWidth,
    h: 1.4,
    fontFace: font,
    fontSize: 54,
    bold: true,
    color: colors.ink,
    align: "center",
    valign: "bottom",
    margin: 0,
  });
  lines(slide, deckSlide.points, {
    x: left,
    y: 4.0,
    w: textWidth,
    h: 1.2,
    fontSize: 20,
    color: colors.muted,
    align: "center",
  });
}

function sectionSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { section } = slideDesign;
  slide.addShape("rect", {
    x: left,
    y: section.bar.y,
    w: section.bar.w,
    h: section.bar.h,
    fill: { color: colors.bullet },
    line: { color: colors.bullet, width: 0 },
  });
  slide.addText(deckSlide.title, {
    x: left,
    y: section.title.y,
    w: textWidth,
    h: section.title.h,
    fontFace: font,
    fontSize: section.title.size,
    bold: true,
    color: colors.ink,
    valign: "top",
    margin: 0,
    fit: "shrink",
  });
  lines(slide, deckSlide.points, {
    x: left,
    y: section.lines.y,
    w: textWidth,
    h: section.lines.h,
    fontSize: section.lines.size,
    color: colors.soft,
    lineSpacingMultiple: 1.3,
  });
}

function columnsSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { body, columns } = slideDesign;
  const both = columnsOf(deckSlide);
  const size = columnPointsSize([...both[0].points, ...both[1].points]);
  both.forEach((column, at) => {
    const x = left + at * (columnWidth + columns.gap);
    slide.addText(column.title, {
      x,
      y: body.y,
      w: columnWidth,
      h: columns.head.h,
      fontFace: font,
      fontSize: columns.head.size,
      bold: true,
      color: colors.ink,
      valign: "bottom",
      margin: 0,
      fit: "shrink",
    });
    slide.addShape("line", {
      x,
      y: body.y + columns.rule,
      w: columnWidth,
      h: 0,
      line: { color: colors.bullet, width: 1.5 },
    });
    points(
      slide,
      colors,
      column.points,
      { x, y: body.y + columns.points, w: columnWidth, h: body.h - columns.points },
      size,
    );
  });
}

function statSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { stat } = slideDesign;
  const value = deckSlide.value?.trim() ?? "";
  if (value) {
    slide.addText([{ text: value, options: { highlight: colors.mark, color: colors.markInk } }], {
      x: left,
      y: stat.value.y,
      w: textWidth,
      h: stat.value.h,
      fontFace: font,
      fontSize: statSize(value),
      bold: true,
      color: colors.ink,
      valign: "middle",
      margin: 0,
      fit: "shrink",
    });
  }
  lines(slide, deckSlide.points, {
    x: left,
    y: stat.lines.y,
    w: textWidth,
    h: stat.lines.h,
    fontSize: stat.lines.size,
    color: colors.soft,
    lineSpacingMultiple: 1.3,
  });
}

function quoteSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { quote } = slideDesign;
  slide.addText("\u201C", {
    x: left - 0.08,
    y: quote.mark.y,
    w: 1.5,
    h: quote.mark.h,
    fontFace: "Georgia",
    fontSize: quote.mark.size,
    color: colors.bullet,
    valign: "top",
    margin: 0,
  });
  slide.addText(deckSlide.title, {
    x: left,
    y: quote.text.y,
    w: textWidth,
    h: quote.text.h,
    fontFace: font,
    fontSize: quoteSize(deckSlide.title),
    color: colors.ink,
    valign: "middle",
    margin: 0,
    lineSpacingMultiple: 1.25,
    fit: "shrink",
  });
  lines(
    slide,
    deckSlide.points.map((line, index) => (index === 0 ? `\u2014 ${line}` : line)),
    {
      x: left,
      y: quote.by.y,
      w: textWidth,
      h: quote.by.h,
      fontSize: quote.by.size,
      color: colors.muted,
    },
  );
}

/**
 * The deck as a .pptx, and how many figures couldn't go in (each slide says
 * so instead).
 */
export async function deckPptxBlob(
  deck: { slides: Slide[]; theme?: SlideTheme },
  options: PptxOptions,
): Promise<{ blob: Blob; failed: number }> {
  const colors = deckColors(deck.theme);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = options.title;
  pptx.author = options.author;
  let failed = 0;
  const total = deck.slides.length;
  deck.slides.forEach((deckSlide, index) => {
    const slide = pptx.addSlide();
    slide.background = { color: colors.paper };
    frame(pptx, slide, colors);
    // Whatever the slide, the notes go with it.
    if (deckSlide.notes?.trim()) slide.addNotes(deckSlide.notes.trim());
    const number = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    if (deckSlide.layout === "title") return coverSlide(slide, colors, deckSlide, options.defaultKicker);
    if (deckSlide.layout === "end") return endSlide(slide, colors, deckSlide);
    labels(slide, colors, options.label, number);
    if (deckSlide.layout === "section") return sectionSlide(slide, colors, deckSlide);
    if (deckSlide.layout === "quote") return quoteSlide(slide, colors, deckSlide);
    title(slide, colors, deckSlide.title);
    if (deckSlide.layout === "points") points(slide, colors, deckSlide.points);
    else if (deckSlide.layout === "columns") columnsSlide(slide, colors, deckSlide);
    else if (deckSlide.layout === "stat") statSlide(slide, colors, deckSlide);
    else if (!figure(slide, colors, deckSlide, options.report)) failed++;
  });
  const blob = (await pptx.write({ outputType: "blob" })) as Blob;
  return { blob, failed };
}

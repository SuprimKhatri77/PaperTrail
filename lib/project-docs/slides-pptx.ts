import PptxGenJS from "pptxgenjs";

import { figureDrawn } from "./canvas";
import { ganttRows, ganttUnitNames } from "./gantt";
import { mimeOf, type StoredImage } from "./images";
import { type Gantt, type ProjectDoc } from "./model";
import { plainText } from "./markup";
import {
  type Deck,
  deckColors,
  figureOfSlide,
  fitInto,
  ganttSizes,
  pointsSize,
  type Slide,
  slideDesign,
} from "./slides";
import { diagramImageKey } from "./use-case";

/*
 * The deck as a PowerPoint file, built in the browser with pptxgenjs. Only
 * the slides page loads this module, and only when the student downloads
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

function points(slide: PptxGenJS.Slide, colors: Colors, items: string[]) {
  if (items.length === 0) return;
  const { body } = slideDesign;
  const size = pointsSize(items);
  slide.addText(
    items.map((text) => ({
      text,
      options: { bullet: { characterCode: "25A0", indent: size * 1.1 }, breakLine: true, paraSpaceAfter: size * 0.55 },
    })),
    {
      x: left,
      y: body.y,
      w: textWidth,
      h: body.h,
      fontFace: font,
      fontSize: size,
      color: colors.soft,
      valign: "top",
      margin: 0,
      lineSpacingMultiple: 1.15,
    },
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

function figure(
  slide: PptxGenJS.Slide,
  colors: Colors,
  deckSlide: Slide,
  doc: ProjectDoc,
  images: ReadonlyMap<string, StoredImage>,
): boolean {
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

/**
 * The deck as a .pptx, and how many figures couldn't go in (each slide says
 * so instead). `images` are the report's, plus a PNG of each drawn diagram
 * (components/project-docs/diagram-images.ts).
 */
export async function deckPptxBlob(
  deck: Deck,
  doc: ProjectDoc,
  images: ReadonlyMap<string, StoredImage>,
): Promise<{ blob: Blob; failed: number }> {
  const colors = deckColors(deck.theme);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  const project = plainText(doc.details.title).trim();
  pptx.title = project || "Project defense";
  pptx.author = doc.details.students
    .map((student) => student.name.trim())
    .filter(Boolean)
    .join(", ");
  let failed = 0;
  const total = deck.slides.length;
  deck.slides.forEach((deckSlide, index) => {
    const slide = pptx.addSlide();
    slide.background = { color: colors.paper };
    frame(pptx, slide, colors);
    // Whatever the slide, the notes go with it.
    if (deckSlide.notes?.trim()) slide.addNotes(deckSlide.notes.trim());
    const number = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    if (deckSlide.layout === "title") {
      slide.addText("Project defense", {
        x: left,
        y: 1.7,
        w: textWidth,
        h: 0.35,
        fontFace: mono,
        fontSize: 12,
        color: colors.muted,
        margin: 0,
      });
      slide.addText([{ text: deckSlide.title, options: { highlight: colors.mark, color: colors.markInk } }], {
        x: left,
        y: 2.15,
        w: textWidth,
        h: 1.9,
        fontFace: font,
        fontSize: 40,
        bold: true,
        color: colors.ink,
        valign: "top",
        margin: 0,
        fit: "shrink",
      });
      slide.addText(
        deckSlide.points.map((text) => ({ text, options: { breakLine: true } })),
        {
          x: left,
          y: 4.3,
          w: textWidth,
          h: 2.3,
          fontFace: font,
          fontSize: 16,
          color: colors.soft,
          valign: "top",
          margin: 0,
          lineSpacingMultiple: 1.35,
        },
      );
      return;
    }
    if (deckSlide.layout === "end") {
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
      slide.addText(
        deckSlide.points.map((text) => ({ text, options: { breakLine: true } })),
        {
          x: left,
          y: 4.0,
          w: textWidth,
          h: 1.2,
          fontFace: font,
          fontSize: 20,
          color: colors.muted,
          align: "center",
          valign: "top",
          margin: 0,
        },
      );
      return;
    }
    labels(slide, colors, project, number);
    title(slide, colors, deckSlide.title);
    if (deckSlide.layout === "points") points(slide, colors, deckSlide.points);
    else if (!figure(slide, colors, deckSlide, doc, images)) failed++;
  });
  const blob = (await pptx.write({ outputType: "blob" })) as Blob;
  return { blob, failed };
}

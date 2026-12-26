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
  figureOfSlide,
  filledSlide,
  fitInto,
  fitTitleLines,
  ganttSizes,
  hasPeople,
  hasTitleBox,
  imageOf,
  kickerOf,
  numericColumn,
  peopleSize,
  creditShown,
  pictureBoxesFor,
  picturePointsSize,
  pointsShareOf,
  pointsSize,
  type PointStyle,
  pointStyleOf,
  quoteSize,
  lookOf,
  type Slide,
  slideColors,
  slideDesign,
  type SlideTheme,
  type SlideTransition,
  splitBlockHeight,
  splitCover,
  type StyleLook,
  statSize,
  tableOf,
  tableSizes,
  timelineOf,
  timelineSizes,
} from "./slides";
import { editStoredZip } from "./stored-zip";
import { diagramImageKey } from "./use-case";

/*
 * A deck as a PowerPoint file, built in the browser with pptxgenjs: the
 * defense slides (with the report's figures) or a presentation of the
 * student's own. Only the slides pages load this module, and only when the student downloads
 * (a dynamic import), so pptxgenjs stays out of every other page.
 * Each style's fonts are ones every computer has (styleLooks): the site's
 * IBM Plex is rarely installed, so Paper gets Arial, and PowerPoint would
 * swap a missing font for something else.
 */

const { left, textWidth } = slideDesign;
/** One slide's colours (slideColors) and its deck's style. */
/** A slide's colours and its style, plus how its points are marked. */
type Colors = ReturnType<typeof slideColors> & { look: StyleLook; points: PointStyle };

/** The heading type of the style, for a title-like box. */
const heading = (colors: Colors) => ({ fontFace: colors.look.heading.pptx, bold: colors.look.heading.bold });
/** A small label in the style's label type (upper case in some styles). */
const labelText = (colors: Colors, text: string) => (colors.look.label.upper ? text.toUpperCase() : text);
const labelType = (colors: Colors) => ({
  fontFace: colors.look.label.pptx,
  ...(colors.look.label.upper ? { charSpacing: 1 } : {}),
});
/**
 * The highlight's band behind a line of text, in ems down from the top of the
 * line's em box (a box of the text's size, centred on the line): as on the
 * screen, from about the top of the capitals to a little under the baseline.
 * Measured in Quick Look, Apple's renderer, with Arial.
 */
const markBand = { top: 0.09, h: 0.88 };
/** A point style as a PowerPoint bullet: a character, or counted (an autonumber scheme). */
const pointBullets: Record<PointStyle, { characterCode: string } | { type: "number"; style: string }> = {
  dots: { characterCode: "25CF" },
  squares: { characterCode: "25A0" },
  dashes: { characterCode: "2013" },
  numbers: { type: "number", style: "arabicPeriod" },
  letters: { type: "number", style: "alphaLcPeriod" },
};

function base64(data: Uint8Array) {
  let binary = "";
  for (let index = 0; index < data.length; index += 0x8000) {
    binary += String.fromCharCode(...data.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/** The style's frame: crop marks, rules, a band across the top or a bar down the side. */
function frame(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors, layout: Slide["layout"]) {
  const { frame: inset, tick, width, height } = slideDesign;
  const { look } = colors;
  const fill = (color: string) => ({ fill: { color }, line: { color, width: 0 } });
  if (look.frame === "none") return;
  const accent = (box: { x: number; y: number; w: number; h: number }) =>
    slide.addShape(pptx.ShapeType.rect, { ...box, ...fill(colors.mark) });
  if (look.frame === "header") {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: width, h: slideDesign.header, ...fill(colors.strip) });
    const { titleRule } = slideDesign;
    if (hasTitleBox(layout)) accent({ x: left, y: titleRule.y, ...titleRule.short });
    return;
  }
  if (look.frame === "underline") {
    const { titleRule } = slideDesign;
    if (splitCover(look, layout)) accent({ x: 0, y: 0, w: width, h: splitBlockHeight(layout) });
    if (hasTitleBox(layout)) accent({ x: left, y: titleRule.y, w: textWidth, h: titleRule.full.h });
    return;
  }
  if (look.frame === "dashed") {
    slide.addShape(pptx.ShapeType.rect, {
      x: inset,
      y: inset,
      w: width - inset * 2,
      h: height - inset * 2,
      line: { color: colors.line, width: 0.75, dashType: "dash" },
    });
    return;
  }
  if (look.frame === "rules") {
    const rule = { line: { color: colors.line, width: 0.75 } };
    if (layout !== "title" && layout !== "end") {
      slide.addShape(pptx.ShapeType.line, { x: left, y: slideDesign.rules.top, w: textWidth, h: 0, ...rule });
    }
    slide.addShape(pptx.ShapeType.line, { x: left, y: slideDesign.rules.foot, w: textWidth, h: 0, ...rule });
    return;
  }
  // A slide filled with the accent (Bold's covers) has no band or bar: it's all accent already.
  if (look.frame === "band" || look.frame === "bar") {
    if (filledSlide(look, layout)) return;
    if (look.frame === "band")
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: width, h: slideDesign.band, ...fill(colors.mark) });
    else {
      const { bar } = slideDesign;
      slide.addShape(pptx.ShapeType.rect, {
        x: bar.x,
        y: inset,
        w: bar.w,
        h: height - inset * 2,
        ...fill(colors.mark),
      });
    }
    return;
  }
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

/** The labels' colour: muted, but the strip's own on Campus's strip. */
const labelColor = (colors: Colors) => (colors.look.frame === "header" ? colors.stripInk : colors.muted);

/** The colours of text on Split's block of accent colour: everything in the accent's ink. */
const onBlock = (colors: Colors): Colors => ({
  ...colors,
  ink: colors.markInk,
  soft: colors.markInk,
  muted: colors.markInk,
  bullet: colors.markInk,
});

/** The mono labels on top: the project's name on the left, the slide's number on the right. */
function labels(slide: PptxGenJS.Slide, colors: Colors, project: string, number: string, color = labelColor(colors)) {
  const { label } = slideDesign;
  const style = {
    ...labelType(colors),
    fontSize: label.size,
    color,
    valign: "middle" as const,
    margin: 0,
  };
  slide.addText(labelText(colors, project), {
    ...style,
    x: left,
    y: label.y,
    w: textWidth - 1.5,
    h: label.h,
    fit: "shrink",
  });
  slide.addText(number, { ...style, x: left + textWidth - 1.5, y: label.y, w: 1.5, h: label.h, align: "right" });
}

function title(slide: PptxGenJS.Slide, colors: Colors, text: string) {
  const { title: box } = slideDesign;
  slide.addText(text, {
    x: left,
    y: box.y,
    w: textWidth,
    h: box.h,
    ...heading(colors),
    fontSize: box.size,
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
      options: {
        // Counted points leave room for "10." before the text, as on screen.
        bullet: {
          ...pointBullets[colors.points],
          indent: size * ("type" in pointBullets[colors.points] ? 1.7 : 1.1),
        },
        breakLine: true,
        paraSpaceAfter: size * 0.55,
      },
    })),
    {
      ...box,
      fontFace: colors.look.body.pptx,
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
  colors: Colors,
  items: string[],
  options: PptxGenJS.TextPropsOptions & { x: number; y: number; w: number; h: number },
) {
  if (items.length === 0) return;
  slide.addText(
    items.map((text) => ({ text, options: { breakLine: true } })),
    { fontFace: colors.look.body.pptx, valign: "top", margin: 0, ...options },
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
    fontFace: colors.look.body.pptx,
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
  const cell = {
    fontFace: colors.look.body.pptx,
    fontSize: size,
    color: colors.ink,
    border,
    valign: "middle" as const,
    margin: 0.03,
  };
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

const imageData = (image: StoredImage) => `data:${mimeOf(image.type)};base64,${base64(image.data)}`;

/**
 * A picture slide's picture in a box (inches): fitted inside it (`contain`) or covering it (`cover`, cropped to the
 * box). Without the picture, a hairline box that says what goes there, as the screen's.
 */
function picture(
  slide: PptxGenJS.Slide,
  colors: Colors,
  deckSlide: Slide,
  images: ReadonlyMap<string, StoredImage> | undefined,
  box: { x: number; y: number; w: number; h: number },
  mode: "contain" | "cover",
) {
  const { alt } = imageOf(deckSlide);
  const image = deckSlide.image?.id ? images?.get(deckSlide.image.id) : undefined;
  if (!image) {
    slide.addText(alt.trim() ? `[image: ${alt.trim()}]` : "", {
      ...box,
      fontFace: colors.look.body.pptx,
      fontSize: 16,
      color: colors.muted,
      align: "center",
      valign: "middle",
      line: { color: colors.line, width: 0.75, dashType: "dash" },
    });
    return;
  }
  const common = { data: imageData(image), altText: alt || deckSlide.title };
  if (mode === "contain") {
    const fit = fitInto(image.width, image.height, box);
    slide.addImage({ ...common, x: box.x + fit.x, y: box.y + fit.y, w: fit.w, h: fit.h });
    return;
  }
  // Covering: the image's own size (in any unit) gives its shape, and `sizing` crops it to fill the box.
  slide.addImage({
    ...common,
    x: box.x,
    y: box.y,
    w: image.width / 96,
    h: image.height / 96,
    sizing: { type: "cover", w: box.w, h: box.h },
  });
}

/** Picture and text: the points on the left, the picture on the right. */
function pictureSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide, options: PptxOptions) {
  const boxes = pictureBoxesFor(pointsShareOf(deckSlide));
  points(slide, colors, deckSlide.points, boxes.points, picturePointsSize(deckSlide));
  const { image } = boxes;
  if (!creditShown(deckSlide)) return picture(slide, colors, deckSlide, options.images, image, "contain");
  // The credit takes a strip under the picture, as on the screen.
  const strip = slideDesign.credit.h;
  picture(slide, colors, deckSlide, options.images, { ...image, h: image.h - strip }, "contain");
  creditLine(slide, colors, deckSlide, { x: image.x, y: image.y + image.h - strip, w: image.w, h: strip });
}

/** A picture's credit in a small muted line, right-aligned in its box. */
function creditLine(
  slide: PptxGenJS.Slide,
  colors: Colors,
  deckSlide: Slide,
  box: { x: number; y: number; w: number; h: number },
) {
  slide.addText(deckSlide.image?.credit ?? "", {
    ...box,
    fontFace: colors.look.body.pptx,
    fontSize: slideDesign.credit.size,
    color: colors.muted,
    align: "right",
    valign: "middle",
    margin: 0,
    fit: "shrink",
  });
}

/** Full picture: the picture covers the slide, the title is on a band of paper across the bottom. */
function photoSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide, options: PptxOptions) {
  const { width, height, photo } = slideDesign;
  const top = height - photo.band.h;
  const credited = creditShown(deckSlide);
  picture(slide, colors, deckSlide, options.images, { x: 0, y: 0, w: width, h: top }, "cover");
  slide.addShape("rect", {
    x: 0,
    y: top,
    w: width,
    h: photo.band.h,
    fill: { color: colors.paper },
    line: { color: colors.line, width: 0.75 },
  });
  slide.addText(deckSlide.title, {
    x: left,
    y: top,
    w: credited ? textWidth - slideDesign.credit.bandWidth : textWidth,
    h: photo.band.h,
    ...heading(colors),
    fontSize: photo.size,
    color: colors.ink,
    valign: "middle",
    margin: 0,
    fit: "shrink",
  });
  if (credited) {
    const { h, bandWidth } = slideDesign.credit;
    creditLine(slide, colors, deckSlide, { x: left + textWidth - bandWidth, y: height - 0.12 - h, w: bandWidth, h });
  }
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
  /** The pictures of a presentation's picture slides, by id. */
  images?: ReadonlyMap<string, StoredImage>;
};

/**
 * The title slide's and the closing slide's title. Without a highlight it is one
 * box that PowerPoint shrinks to fit. With one, the highlight is a box behind
 * each line, not PowerPoint's text highlight: Keynote, Quick Look and Google
 * Slides drop that, and the title, in the highlight's ink, would vanish on dark
 * paper. So the title is broken into lines here (fitTitleLines, measured in its
 * font), each line its own box that doesn't wrap, with the band (markBand) behind
 * it and 0.08em of padding either side.
 */
function markedTitle(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  colors: Colors,
  text: string,
  box: {
    y: number;
    h: number;
    size: number;
    min: number;
    lineHeight: number;
    align: "left" | "center";
    valign: "top" | "bottom";
  },
) {
  const type = heading(colors);
  if (!colors.highlight) {
    slide.addText(text, {
      x: left,
      y: box.y,
      w: textWidth,
      h: box.h,
      ...type,
      fontSize: box.size,
      color: colors.ink,
      align: box.align,
      valign: box.valign,
      margin: 0,
      fit: "shrink",
    });
    return;
  }
  const measure = (line: string, size: number) => textWidthOf(line, type.fontFace, size, type.bold);
  const fitted = fitTitleLines(text, { ...box, w: textWidth - (0.16 * box.size) / 72 }, measure);
  const em = fitted.size / 72;
  const pad = 0.08 * em;
  const lineH = em * box.lineHeight;
  const top = box.valign === "top" ? box.y : box.y + box.h - fitted.lines.length * lineH;
  fitted.lines.forEach((line, index) => {
    const y = top + index * lineH;
    const width = Math.min(textWidth, measure(line, fitted.size) + 2 * pad);
    slide.addShape(pptx.ShapeType.rect, {
      x: box.align === "left" ? left : left + (textWidth - width) / 2,
      y: y + (lineH - em) / 2 + markBand.top * em,
      w: width,
      h: markBand.h * em,
      fill: { color: colors.mark },
      line: { color: colors.mark, width: 0 },
    });
    slide.addText(line, {
      x: box.align === "left" ? left + pad : left,
      y,
      w: box.align === "left" ? textWidth - pad : textWidth,
      h: lineH,
      ...type,
      fontSize: fitted.size,
      color: colors.markInk,
      align: box.align,
      valign: "middle",
      margin: 0,
      wrap: false,
    });
  });
}

/** The title slide: the line above, the title on the highlight, the lines under it, Presented by / to. */
function coverSlide(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide, defaultKicker: string) {
  const { cover } = slideDesign;
  const kicker = kickerOf(deckSlide, defaultKicker);
  const top = splitCover(colors.look, "title") ? onBlock(colors) : colors;
  if (kicker) {
    slide.addText(labelText(colors, kicker), {
      x: left,
      y: cover.kicker.y,
      w: textWidth,
      h: cover.kicker.h,
      ...labelType(colors),
      fontSize: cover.kicker.size,
      color: top.muted,
      margin: 0,
      fit: "shrink",
    });
  }
  markedTitle(pptx, slide, top, deckSlide.title, {
    y: cover.hero.y,
    h: cover.hero.h,
    size: cover.hero.size,
    min: 24,
    lineHeight: 1.15,
    align: "left",
    valign: "top",
  });
  const people = hasPeople(deckSlide);
  lines(slide, colors, deckSlide.points, {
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
  for (const [group, names, x] of groups) {
    if (names.length === 0) continue;
    slide.addText(labelText(colors, group), {
      x,
      y: cover.people.y,
      w: half,
      h: cover.people.labelH,
      ...labelType(colors),
      fontSize: cover.people.labelSize,
      color: colors.muted,
      valign: "middle",
      margin: 0,
    });
    lines(slide, colors, names, {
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

function endSlide(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { title: box } = slideDesign.end;
  markedTitle(pptx, slide, splitCover(colors.look, "end") ? onBlock(colors) : colors, deckSlide.title, {
    y: box.y,
    h: box.h,
    size: 54,
    min: 28,
    lineHeight: 1.05,
    align: "center",
    valign: "bottom",
  });
  lines(slide, colors, deckSlide.points, {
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
  const top = splitCover(colors.look, "section") ? onBlock(colors) : colors;
  slide.addShape("rect", {
    x: left,
    y: section.bar.y,
    w: section.bar.w,
    h: section.bar.h,
    fill: { color: top.bullet },
    line: { color: top.bullet, width: 0 },
  });
  slide.addText(deckSlide.title, {
    x: left,
    y: section.title.y,
    w: textWidth,
    h: section.title.h,
    ...heading(colors),
    fontSize: section.title.size,
    color: top.ink,
    valign: "top",
    margin: 0,
    fit: "shrink",
  });
  lines(slide, colors, deckSlide.points, {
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
      ...heading(colors),
      fontSize: columns.head.size,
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

/** The table: the header on a rule of the accent colour, hairlines between the rows, a column of numbers on the right. */
function tableSlide(slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { body, table: design } = slideDesign;
  const { head, rows, columns } = tableOf(deckSlide.points);
  if (columns === 0) return;
  const { rowH, size } = tableSizes(rows.length + 1);
  const none = { type: "none" as const };
  const cell = (isHead: boolean, at: number): PptxGenJS.TableCell["options"] => ({
    fontFace: isHead ? colors.look.heading.pptx : colors.look.body.pptx,
    bold: isHead ? colors.look.heading.bold : false,
    fontSize: size,
    color: isHead ? colors.ink : colors.soft,
    align: numericColumn({ rows }, at) ? "right" : "left",
    valign: "middle",
    margin: [0, design.pad, 0, 0],
    border: [
      none,
      none,
      isHead ? { type: "solid", pt: 1.5, color: colors.bullet } : { type: "solid", pt: 0.5, color: colors.line },
      none,
    ],
  });
  slide.addTable(
    [head, ...rows].map((row, index) => row.map((text, at) => ({ text, options: cell(index === 0, at) }))),
    { x: left, y: body.y, w: textWidth, colW: Array.from({ length: columns }, () => textWidth / columns), rowH },
  );
}

/** The timeline: a line across the text, a dot on it for each step, the "when" above the dot and the "what" below. */
function timelineSlide(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { timeline } = slideDesign;
  const steps = timelineOf(deckSlide.points);
  if (steps.length === 0) return;
  const { what, when } = timelineSizes(steps.length);
  const share = textWidth / steps.length;
  slide.addShape(pptx.ShapeType.line, {
    x: left,
    y: timeline.line.y,
    w: textWidth,
    h: 0,
    line: { color: colors.bullet, width: 1.5 },
  });
  steps.forEach((step, index) => {
    const x = left + index * share;
    const centre = x + share / 2;
    slide.addShape(pptx.ShapeType.ellipse, {
      x: centre - timeline.dot / 2,
      y: timeline.line.y - timeline.dot / 2,
      w: timeline.dot,
      h: timeline.dot,
      fill: { color: colors.bullet },
      line: { color: colors.paper, width: timeline.ring * 72 },
    });
    const box = { x: x + timeline.gap, w: share - timeline.gap * 2, margin: 0 };
    if (step.when)
      slide.addText(labelText(colors, step.when), {
        ...box,
        ...labelType(colors),
        y: timeline.when.y,
        h: timeline.when.h,
        fontSize: when,
        color: colors.muted,
        align: "center",
        valign: "bottom",
        fit: "shrink",
      });
    if (step.what)
      slide.addText(step.what, {
        ...box,
        y: timeline.what.y,
        h: timeline.what.h,
        fontFace: colors.look.body.pptx,
        fontSize: what,
        color: colors.soft,
        align: "center",
        valign: "top",
        lineSpacingMultiple: 1.1,
      });
  });
}

/**
 * How wide a line of text is, in inches, at `size` points in a font: measured
 * by the browser (which has the same fonts as the computer that opens the
 * file, near enough), or guessed when it can't.
 */
function textWidthOf(text: string, font: string, size: number, bold: boolean) {
  const context = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!context) return (text.length * size * 0.62) / 72;
  context.font = `${bold ? "bold " : ""}${size}px "${font}", Arial, sans-serif`;
  return context.measureText(text).width / 72;
}

function statSlide(pptx: PptxGenJS, slide: PptxGenJS.Slide, colors: Colors, deckSlide: Slide) {
  const { stat } = slideDesign;
  const value = deckSlide.value?.trim() ?? "";
  if (value) {
    const size = statSize(value);
    const em = size / 72;
    const type = heading(colors);
    // The highlight is a box behind the number, not PowerPoint's text highlight: Keynote and Google Slides drop that,
    // and a big number in the highlight's ink would vanish on dark paper. Its band is markBand; the number sits
    // 0.08em in, as the screen's padding.
    if (colors.highlight) {
      const width = Math.min(textWidth, textWidthOf(value, type.fontFace, size, type.bold) + 0.16 * em);
      const top = stat.value.y + (stat.value.h - em) / 2;
      slide.addShape(pptx.ShapeType.rect, {
        x: left,
        y: top + markBand.top * em,
        w: width,
        h: markBand.h * em,
        fill: { color: colors.mark },
        line: { color: colors.mark, width: 0 },
      });
    }
    slide.addText(value, {
      x: left + (colors.highlight ? 0.08 * em : 0),
      y: stat.value.y,
      w: textWidth,
      h: stat.value.h,
      ...type,
      fontSize: size,
      color: colors.highlight ? colors.markInk : colors.ink,
      valign: "middle",
      margin: 0,
      fit: "shrink",
    });
  }
  lines(slide, colors, deckSlide.points, {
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
    fontFace: colors.look.heading.pptx,
    fontSize: quoteSize(deckSlide.title),
    color: colors.ink,
    valign: "middle",
    margin: 0,
    lineSpacingMultiple: 1.25,
    fit: "shrink",
  });
  lines(
    slide,
    colors,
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
  const look = lookOf(deck.theme);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = options.title;
  pptx.author = options.author;
  let failed = 0;
  const total = deck.slides.length;
  const bullets: string[] = [];
  deck.slides.forEach((deckSlide, index) => {
    const slide = pptx.addSlide();
    const colors: Colors = {
      ...slideColors(deck.theme, deckSlide.layout),
      look,
      points: pointStyleOf(deckSlide, deck.theme),
    };
    bullets.push(colors.bullet);
    slide.background = { color: colors.paper };
    // A full picture has no frame: the picture covers it.
    if (deckSlide.layout !== "photo") frame(pptx, slide, colors, deckSlide.layout);
    // Whatever the slide, the notes go with it.
    if (deckSlide.notes?.trim()) slide.addNotes(deckSlide.notes.trim());
    const number = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    if (deckSlide.layout === "title") return coverSlide(pptx, slide, colors, deckSlide, options.defaultKicker);
    if (deckSlide.layout === "end") return endSlide(pptx, slide, colors, deckSlide);
    if (deckSlide.layout === "photo") return photoSlide(slide, colors, deckSlide, options);
    const onSplitBlock = deckSlide.layout === "section" && splitCover(look, "section");
    labels(slide, colors, options.label, number, onSplitBlock ? colors.markInk : labelColor(colors));
    if (deckSlide.layout === "section") return sectionSlide(slide, colors, deckSlide);
    if (deckSlide.layout === "quote") return quoteSlide(slide, colors, deckSlide);
    title(slide, colors, deckSlide.title);
    if (deckSlide.layout === "points") points(slide, colors, deckSlide.points);
    else if (deckSlide.layout === "picture") pictureSlide(slide, colors, deckSlide, options);
    else if (deckSlide.layout === "columns") columnsSlide(slide, colors, deckSlide);
    else if (deckSlide.layout === "stat") statSlide(pptx, slide, colors, deckSlide);
    else if (deckSlide.layout === "table") tableSlide(slide, colors, deckSlide);
    else if (deckSlide.layout === "timeline") timelineSlide(pptx, slide, colors, deckSlide);
    else if (!figure(slide, colors, deckSlide, options.report)) failed++;
  });
  const file = (await pptx.write({ outputType: "uint8array" })) as Uint8Array<ArrayBuffer>;
  return {
    blob: new Blob([withSlideFixes(file, bullets, deck.theme?.transition)], { type: pptxType }),
    failed,
  };
}

const pptxType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/**
 * Each animation as a PowerPoint transition (the effect inside <p:transition>). A dir is where the slide moves:
 * Slide in covers from the right (moving left), Wipe reveals from the left (moving right). Glide has no match:
 * a fade. None adds no transition at all.
 */
const transitionEffects: Record<SlideTransition, string | null> = {
  none: null,
  fade: "<p:fade/>",
  glide: "<p:fade/>",
  slide: '<p:cover dir="l"/>',
  zoom: "<p:zoom/>",
  wipe: '<p:wipe dir="r"/>',
};

/**
 * A slide's XML with the deck's animation into it, as present mode does on screen: PowerPoint, Keynote and Google
 * Slides play it when the deck is presented. pptxgenjs has no option for transitions. The schema puts <p:transition>
 * right after the slide's colour mapping (<p:clrMapOvr>), before any timing; a slide that already has one is left alone.
 */
export function withTransition(xml: string, transition: SlideTransition): string {
  const effect = transitionEffects[transition];
  if (!effect || xml.includes("<p:transition")) return xml;
  return xml.replace("</p:clrMapOvr>", `</p:clrMapOvr><p:transition spd="med">${effect}</p:transition>`);
}

/** Each slide's bullets coloured (below), then the deck's animation into it, if it has one. */
export function withSlideFixes(
  file: Uint8Array<ArrayBuffer>,
  bullets: string[],
  transition: SlideTransition = "none",
): Uint8Array<ArrayBuffer> {
  const coloured = withBulletColors(file, bullets);
  if (transition === "none") return coloured;
  try {
    const edit = (xml: string) => withTransition(xml, transition);
    return editStoredZip(coloured, (name) => (/^ppt\/slides\/slide\d+\.xml$/.test(name) ? edit : undefined));
  } catch (error) {
    console.warn("Couldn't add the PowerPoint's slide transitions", error);
    return coloured;
  }
}

/**
 * The file with each slide's bullets in its bullet colour, as on screen. pptxgenjs has no option for a bullet's
 * colour, and without one PowerPoint draws the bullet in the text's colour, while Keynote and Quick Look take the
 * master's black: invisible on dark paper. So `<a:buClr>` goes into every bulleted paragraph, before the bullet's
 * size, where the format wants it. pptxgenjs writes the zip stored (JSZip's default), so its XML is edited in place;
 * should a file ever come out otherwise, it's kept as it is, with the bullets in their old colour.
 */
export function withBulletColors(file: Uint8Array<ArrayBuffer>, bullets: string[]): Uint8Array<ArrayBuffer> {
  try {
    return editStoredZip(file, (name) => {
      const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
      const color = slide ? bullets[Number(slide[1]) - 1] : undefined;
      if (!color) return undefined;
      // Both kinds pptxgenjs writes: a character (<a:buChar>) and counted points (<a:buFont/><a:buAutoNum>).
      return (xml) =>
        xml.replace(
          /<a:buSzPct val="100000"\/>(?=<a:buChar|<a:buFont typeface="\+mj-lt"\/><a:buAutoNum)/g,
          `<a:buClr><a:srgbClr val="${color}"/></a:buClr><a:buSzPct val="100000"/>`,
        );
    });
  } catch (error) {
    console.warn("Couldn't colour the PowerPoint's bullets", error);
    return file;
  }
}

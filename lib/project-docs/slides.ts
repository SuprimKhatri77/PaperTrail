import { z } from "zod";

import { figureDrawn } from "./canvas";
import { plainText, textLines } from "./markup";
import { type FigureBlock, newId, type ProjectDoc, type Section, studentsInOrder } from "./model";
import { universities } from "./universities";

/*
 * Defense slides built from the report, with simple rules and no AI: a title
 * slide from the cover details, a slide for each part a defense talks about
 * (found by its heading: the problem, the objectives, the methodology, the
 * results, the conclusion), the drawn diagrams and the Gantt chart, and a
 * thank-you slide. Paragraphs become points sentence by sentence, trimmed
 * (toBullets). The student edits the deck afterwards; a figure's slide keeps
 * only the figure's id, so it always shows the report's current drawing.
 */

/** Ids end up in IndexedDB and the page, as the draft's do (model.ts). */
const idSchema = z.string().regex(/^[\w-]{1,64}$/);

export const slideLayouts = [
  "title",
  "points",
  "figure",
  "gantt",
  "end",
  "section",
  "columns",
  "stat",
  "quote",
  "picture",
  "photo",
  "table",
  "timeline",
] as const;
export type SlideLayout = (typeof slideLayouts)[number];

/**
 * The layouts a student can add or switch a slide to: every one but the
 * figure and Gantt slides, which show a figure of the report and come only
 * from it.
 */
export const textLayouts = [
  "points",
  "columns",
  "stat",
  "quote",
  "section",
  "title",
  "end",
  "picture",
  "photo",
  "table",
  "timeline",
] as const satisfies readonly SlideLayout[];
export type TextLayout = (typeof textLayouts)[number];

/** What each layout is called in the editor. */
export const layoutNames: Record<SlideLayout, string> = {
  title: "Title",
  points: "Points",
  figure: "Figure",
  gantt: "Gantt chart",
  end: "Closing",
  section: "Section break",
  columns: "Two columns",
  stat: "Big number",
  quote: "Quote",
  picture: "Picture and text",
  photo: "Full picture",
  table: "Table",
  timeline: "Timeline",
};

/** Layouts that show a picture the student adds (stored apart: images.ts), not a figure of the report. */
export const pictureLayouts = ["picture", "photo"] as const satisfies readonly SlideLayout[];
export const hasPicture = (layout: SlideLayout) => (pictureLayouts as readonly string[]).includes(layout);

/** Longest a slide's fields get, as a saved deck allows (the editor clamps to these, so a long paste can't break loading). */
export const slideLimits = {
  title: 300,
  points: 40,
  point: 1000,
  notes: 5000,
  kicker: 200,
  people: 12,
  person: 200,
  value: 40,
  alt: 300,
  credit: 300,
  source: 500,
} as const;

/** Most points a slide shows before the rest move to a slide of their own. */
export const pointsPerSlide = 6;
/** Most slides one part of the report becomes: a defense summarises, it doesn't read the report out. */
export const slidesPerPart = 2;
/** Longest a point gets, in words, before it's cut. */
export const wordsPerPoint = 20;

const pointsSchema = z.array(z.string().max(slideLimits.point)).max(slideLimits.points);

/** How a slide's points are marked: a marker, or counted (1. 2. 3. / a. b. c.). */
export const pointStyles = ["dots", "squares", "dashes", "numbers", "letters"] as const;
export type PointStyle = (typeof pointStyles)[number];
export const pointStyleNames: Record<PointStyle, string> = {
  dots: "Dots",
  squares: "Squares",
  dashes: "Dashes",
  numbers: "1. 2. 3.",
  letters: "a. b. c.",
};

const columnSchema = z.object({ title: z.string().max(slideLimits.title), points: pointsSchema });
export type SlideColumn = z.infer<typeof columnSchema>;

/*
 * What each layout shows from a slide: the title (a quote's words, a section's
 * name), and `points` (a points slide's points; the lines under a title,
 * section, closing or big number; a quote's source). A title slide also has
 * `kicker`, `by` and `to`; a two-column slide `columns`; a big number `value`.
 * A table's rows and a timeline's steps are `points` lines too (cells split with "|": see tableOf and timelineOf).
 * Fields another layout uses stay when the layout changes, so switching back
 * loses nothing.
 */
const slideSchema = z.object({
  id: idSchema,
  layout: z.enum(slideLayouts),
  title: z.string().max(slideLimits.title),
  /**
   * The points (a points slide), or the lines under the title (the title and
   * the end slides). A figure's slide has none.
   */
  points: pointsSchema,
  /** A figure or Gantt slide: the report's figure block it shows. */
  figureId: idSchema.optional(),
  /** What the student says on this slide: shown in Present mode and in PowerPoint's notes, never on the slide. */
  notes: z.string().max(slideLimits.notes).optional(),
  /** How the points are marked (points, picture and two-column slides). Unset: the style's own marker (pointStyleOf). */
  pointStyle: z.enum(pointStyles).optional(),
  /** A title slide's line above the title: the course or the event. Unset on a defense deck: "Project defense". */
  kicker: z.string().max(slideLimits.kicker).optional(),
  /** A title slide's presenters ("Name, roll no. 12") and who it's presented to, one a line. */
  by: z.array(z.string().max(slideLimits.person)).max(slideLimits.people).optional(),
  to: z.array(z.string().max(slideLimits.person)).max(slideLimits.people).optional(),
  /** A two-column slide's columns, each with its heading and points. */
  columns: z.array(columnSchema).max(2).optional(),
  /**
   * Picture and text: the points' share of the slide's text width, as the student dragged the line between them and
   * the picture (pictureSplit). Unset: the design's own split. Kept loose here and clamped where it's used, so an
   * odd value never stops a saved deck from loading.
   */
  pointsShare: z.number().optional(),
  /** A big-number slide's number ("68%", "3x", "Rs 1.2 lakh"); its points are the lines under it. */
  value: z.string().max(slideLimits.value).optional(),
  /**
   * A picture slide's picture: `id` is the stored image's (unset: a placeholder still to fill) and `alt` says what it
   * shows, as its alt text and as what the placeholder says ("a photo of the water filter"). A picture found by search
   * keeps its `credit` line (shown on the slide) and `source` (the work's page); the student's own picture has neither.
   */
  image: z
    .object({
      id: idSchema.optional(),
      alt: z.string().max(slideLimits.alt),
      credit: z.string().max(slideLimits.credit).optional(),
      // Only web pages: the source becomes a link, and a `javascript:` one must never be.
      source: z
        .string()
        .url()
        .max(slideLimits.source)
        .refine((url) => /^https?:\/\//i.test(url))
        .optional(),
    })
    .optional(),
});

/** The highlighter colours offered for the project's name (the first is the site's own). */
export const markPresets = [
  { name: "Yellow", color: "F1F47E" },
  { name: "Green", color: "B7F0C8" },
  { name: "Blue", color: "BFDBFE" },
  { name: "Pink", color: "FBCFE8" },
  { name: "Orange", color: "FED7AA" },
  { name: "Violet", color: "DDD6FE" },
] as const;

/** Six hex digits, uppercase, no "#": how a colour is kept (and what PowerPoint takes). */
export const markPattern = /^[0-9A-F]{6}$/;

/** The deck's styles: each its own type, frame, bullets and way of showing the accent colour. */
export const slideStyles = ["paper", "editorial", "bold", "grid", "campus", "minimal", "chalk", "split"] as const;
export type SlideStyle = (typeof slideStyles)[number];

/**
 * How each slide comes in when the deck is presented (Present mode, and the PowerPoint file's slide transitions).
 * None unless the student picks one. Each has a PowerPoint transition of its own except Glide, a fade there.
 */
export const slideTransitions = ["none", "fade", "glide", "slide", "zoom", "wipe"] as const;
export type SlideTransition = (typeof slideTransitions)[number];
export const transitionLooks: Record<SlideTransition, { name: string; description: string }> = {
  none: { name: "None", description: "The next slide just appears." },
  fade: { name: "Fade", description: "Each slide fades in." },
  glide: { name: "Glide", description: "A fade with a short glide from the side it comes from." },
  slide: { name: "Slide in", description: "Each slide slides in over the last, from the right." },
  zoom: { name: "Zoom", description: "Each slide grows into place as it fades in." },
  wipe: { name: "Wipe", description: "Each slide is wiped in from the left." },
};

const themeSchema = z.object({
  mark: z.string().regex(markPattern),
  paper: z.enum(["light", "dark"]),
  /** Optional, so decks saved before styles existed still load: they get Paper. */
  style: z.enum(slideStyles).optional(),
  /** Optional: decks saved before animations could be picked have none. */
  transition: z.enum(slideTransitions).optional(),
});
export type SlideTheme = z.infer<typeof themeSchema>;
export const defaultTheme: SlideTheme = { mark: markPresets[0].color, paper: "light", style: "paper" };

/** A typeface on screen (a CSS font stack) and in PowerPoint (one every computer has). */
type Typeface = { web: string; pptx: string };

export type StyleLook = {
  name: string;
  description: string;
  heading: Typeface & { bold: boolean };
  body: Typeface;
  /** The small labels on top (the presentation's name, the slide's number), and Presented by / to. */
  label: Typeface & { upper: boolean };
  /**
   * crop: a hairline frame with crop marks. rules: a hairline under the labels and one at the foot.
   * band: a band of the accent colour across the top. bar: a bar of it down the left side.
   * header: a strip of ink across the top, the labels on it, and a short accent rule under each title.
   * none: nothing. dashed: a dashed hairline frame, no crop marks. underline: an accent rule the text's width under each title.
   */
  frame: "crop" | "rules" | "band" | "bar" | "header" | "none" | "dashed" | "underline";
  bullet: "square" | "dash" | "circle";
  /** The title, the closing title and a big number sit on the highlight (else they're plain ink). */
  highlight: boolean;
  /** The title, section and closing slides are filled with the accent colour, their text in its ink. */
  filledCovers: boolean;
  /** The title, section and closing slides open on a block of the accent colour, their title in its ink (Split). */
  splitCovers: boolean;
  /** The style's own paper colours, over the base ones (Chalk's slate and whiteboard). */
  palette?: { light?: Partial<Palette>; dark?: Partial<Palette> };
};

/** The colours a paper gives a deck: the background, the text in three strengths, and the hairlines. */
type Palette = { paper: string; ink: string; soft: string; muted: string; line: string };

const plexSans = "var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif";
const plexMono = "var(--font-plex-mono), ui-monospace, monospace";
const georgia = 'Georgia, "Times New Roman", serif';
const arial = "Arial, Helvetica, sans-serif";
const helvetica = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const trebuchet = '"Trebuchet MS", "Segoe UI", sans-serif';

/**
 * How each style looks. The positions are the same in all of them
 * (slideDesign), so a slide's text never moves when the style changes; the
 * type, the frame, the bullets and the accent do. Fonts are ones PowerPoint
 * finds on any computer, so the download looks like the screen (Paper keeps
 * the site's IBM Plex on screen, and gets Arial in PowerPoint).
 */
export const styleLooks: Record<SlideStyle, StyleLook> = {
  paper: {
    name: "Paper",
    description: "The site's own: a hairline frame, mono labels, the title on a highlighter.",
    heading: { web: plexSans, pptx: "Arial", bold: true },
    body: { web: plexSans, pptx: "Arial" },
    label: { web: plexMono, pptx: "Courier New", upper: false },
    frame: "crop",
    bullet: "square",
    highlight: true,
    filledCovers: false,
    splitCovers: false,
  },
  editorial: {
    name: "Editorial",
    description: "Like a printed journal: serif type, thin rules, dashes for bullets.",
    heading: { web: georgia, pptx: "Georgia", bold: false },
    body: { web: georgia, pptx: "Georgia" },
    label: { web: arial, pptx: "Arial", upper: true },
    frame: "rules",
    bullet: "dash",
    highlight: false,
    filledCovers: false,
    splitCovers: false,
  },
  bold: {
    name: "Bold",
    description: "Loud: the title and section slides in your colour, heavy type, a band on top.",
    heading: { web: '"Arial Black", "Arial Bold", Arial, sans-serif', pptx: "Arial Black", bold: false },
    body: { web: arial, pptx: "Arial" },
    label: { web: arial, pptx: "Arial", upper: true },
    frame: "band",
    bullet: "circle",
    highlight: true,
    filledCovers: true,
    splitCovers: false,
  },
  grid: {
    name: "Grid",
    description: "Swiss and quiet: Helvetica, lots of room, a bar of your colour down the side.",
    heading: { web: helvetica, pptx: "Arial", bold: true },
    body: { web: helvetica, pptx: "Arial" },
    label: { web: helvetica, pptx: "Arial", upper: true },
    frame: "bar",
    bullet: "square",
    highlight: false,
    filledCovers: false,
    splitCovers: false,
  },
  campus: {
    name: "Campus",
    description:
      "Like a college report: a dark strip across the top with the labels, serif titles with a short rule of your colour under them.",
    heading: { web: georgia, pptx: "Georgia", bold: true },
    body: { web: arial, pptx: "Arial" },
    label: { web: arial, pptx: "Arial", upper: true },
    frame: "header",
    bullet: "square",
    highlight: false,
    filledCovers: false,
    splitCovers: false,
  },
  minimal: {
    name: "Minimal",
    description: "Nothing but the words: no frame, light-weight titles, your colour only on the bullets.",
    heading: { web: helvetica, pptx: "Arial", bold: false },
    body: { web: helvetica, pptx: "Arial" },
    label: { web: helvetica, pptx: "Arial", upper: false },
    frame: "none",
    bullet: "dash",
    highlight: false,
    filledCovers: false,
    splitCovers: false,
  },
  chalk: {
    name: "Chalk",
    description:
      "A board: chalk-white type on slate (on dark paper), or ink on a whiteboard (on light), a dashed chalk line round the slide.",
    heading: { web: trebuchet, pptx: "Trebuchet MS", bold: true },
    body: { web: trebuchet, pptx: "Trebuchet MS" },
    label: { web: trebuchet, pptx: "Trebuchet MS", upper: false },
    frame: "dashed",
    bullet: "circle",
    highlight: false,
    filledCovers: false,
    splitCovers: false,
    palette: {
      dark: { paper: "1E2B26", ink: "F1F0E8", soft: "DAD8CC", muted: "A3ADA5", line: "5B6B63" },
      light: { paper: "FBFBF8", ink: "1F2933", soft: "3E4C59", muted: "616E7C", line: "C9CFD6" },
    },
  },
  split: {
    name: "Split",
    description:
      "Half and half: the title, section and closing slides open on a block of your colour; a rule of it under every title.",
    heading: { web: arial, pptx: "Arial", bold: true },
    body: { web: arial, pptx: "Arial" },
    label: { web: arial, pptx: "Arial", upper: true },
    frame: "underline",
    bullet: "square",
    highlight: false,
    filledCovers: false,
    splitCovers: true,
  },
};

/** The look of a deck's style (Paper for a deck saved before styles). */
export const lookOf = (theme?: SlideTheme) => styleLooks[theme?.style ?? "paper"];

const lookPoints: Record<StyleLook["bullet"], PointStyle> = { square: "squares", dash: "dashes", circle: "dots" };

/** The slide's point style: its own pick, else its style's marker. */
export function pointStyleOf(slide: { pointStyle?: PointStyle }, theme?: SlideTheme): PointStyle {
  return slide.pointStyle ?? lookPoints[lookOf(theme).bullet];
}

/** The layouts whose points are a marked list (and so take a point style). */
export const pointStyleLayouts: readonly SlideLayout[] = ["points", "picture", "columns"];

/**
 * The slides the style gallery draws each style on, so a student sees a style on their own cover, their own content
 * and their own closing: the first slide, the first content slide (not a title, section or closing) and the first
 * section or closing slide. A deck without one of those gives the next slides in order instead, and a short deck
 * gives fewer than three.
 */
export function gallerySlides(slides: Slide[]): Slide[] {
  const covers = ["title", "section", "end"];
  const first = slides[0];
  if (!first) return [];
  const content = slides.find((slide) => !covers.includes(slide.layout));
  const closing = slides.find((slide, at) => at > 0 && (slide.layout === "section" || slide.layout === "end"));
  const picked = [first, content, closing].filter(
    (slide, at, all): slide is Slide => slide !== undefined && all.indexOf(slide) === at,
  );
  for (const slide of slides) {
    if (picked.length >= 3) break;
    if (!picked.includes(slide)) picked.push(slide);
  }
  // Deck order, so the three read like the deck does.
  return picked.sort((a, b) => slides.indexOf(a) - slides.indexOf(b));
}

/** Whether a slide of this layout is filled with the accent colour under the style (Bold's title, section and closing slides). */
export const filledSlide = (look: StyleLook, layout: SlideLayout) =>
  look.filledCovers && (layout === "title" || layout === "section" || layout === "end");

/** Whether a slide of this layout opens on a block of the accent colour under the style (Split's title, section and closing slides). */
export const splitCover = (look: StyleLook, layout: SlideLayout) =>
  look.splitCovers && (layout === "title" || layout === "section" || layout === "end");

/** How far down a split slide's block of accent colour reaches (inches): to just below the slide's main title box. */
export const splitBlockHeight = (layout: SlideLayout) =>
  layout === "title"
    ? slideDesign.cover.hero.y + slideDesign.cover.hero.h + 0.1
    : layout === "section"
      ? slideDesign.section.title.y + slideDesign.section.title.h + 0.05
      : slideDesign.end.title.y + slideDesign.end.title.h + 0.1;

/** Whether a slide of this layout has the usual title box (so the styles with a rule under the title draw it). */
export const hasTitleBox = (layout: SlideLayout) =>
  layout !== "title" && layout !== "end" && layout !== "section" && layout !== "quote" && layout !== "photo";

export const deckSchema = z.object({
  version: z.literal(1),
  slides: z.array(slideSchema).max(200),
  /** The report's updatedAt when the deck was built, to tell when the report has changed since. */
  builtFrom: z.string(),
  updatedAt: z.string(),
  /** Optional, so decks saved before themes existed still load: they get the default. */
  theme: themeSchema.optional(),
});

/**
 * A presentation of the student's own (the Slides tool), not built from a
 * report: no figures, and no report to compare with.
 */
export const presentationSchema = z.object({
  version: z.literal(1),
  /** Which of the student's presentations this is. Unset only on the one saved before there could be several. */
  id: idSchema.optional(),
  slides: z.array(slideSchema).max(200),
  updatedAt: z.string(),
  theme: themeSchema.optional(),
});

export type Slide = z.infer<typeof slideSchema>;
export type Deck = z.infer<typeof deckSchema>;
export type Presentation = z.infer<typeof presentationSchema>;

/** Short words with a full stop that don't end a sentence. */
const abbreviations = new Set([
  "e.g",
  "i.e",
  "etc",
  "vs",
  "dr",
  "mr",
  "mrs",
  "ms",
  "prof",
  "fig",
  "no",
  "approx",
  "st",
  "jr",
  "sr",
  "pvt",
  "ltd",
  "inc",
  "dept",
]);

/**
 * A paragraph's sentences: split after ". ", "? " or "! " when the next one
 * starts like a sentence (a capital, a digit, a quote or a bracket), but not
 * after an abbreviation ("e.g.", "Dr."), an initial ("A.") or inside a number.
 */
export function splitSentences(paragraph: string): string[] {
  const pieces = paragraph.split(/(?<=[.!?])\s+(?=["“'‘(]?[A-Z0-9])/);
  const sentences: string[] = [];
  for (const piece of pieces) {
    const previous = sentences.at(-1);
    const lastWord = previous?.match(/(\S+)\.$/)?.[1].toLowerCase();
    if (previous !== undefined && lastWord && (abbreviations.has(lastWord) || /^[a-z]$/i.test(lastWord))) {
      sentences[sentences.length - 1] = `${previous} ${piece}`;
    } else sentences.push(piece);
  }
  return sentences.map((sentence) => sentence.trim()).filter(Boolean);
}

/**
 * A point as a slide shows it: one line of plain words, without the full stop
 * at its end, cut to `words` words. A long one is cut after a comma or a colon
 * when there is one past the first third, else after the last word that fits,
 * and ends with "…".
 */
export function trimPoint(text: string, words = wordsPerPoint): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const all = clean.split(" ");
  if (all.length <= words) return clean.replace(/(?<!\.)\.$/, "");
  const kept = all.slice(0, words);
  let cut = kept.length;
  for (let index = kept.length - 1; index >= Math.ceil(words / 3); index--) {
    if (/[,;:]$/.test(kept[index])) {
      cut = index + 1;
      break;
    }
  }
  return `${kept
    .slice(0, cut)
    .join(" ")
    .replace(/[,;:.]$/, "")}…`;
}

/**
 * A text block (the editor's markup) as points: each list item is one, and a
 * paragraph gives one per sentence. Bold and italic marks go; points left
 * empty are dropped.
 */
export function toBullets(text: string): string[] {
  const points: string[] = [];
  for (const line of textLines(text)) {
    const plain = plainText(line.text).trim();
    if (!plain) continue;
    const parts = line.kind === "text" ? splitSentences(plain) : [plain];
    for (const part of parts) {
      const point = trimPoint(part);
      if (point) points.push(point);
    }
  }
  return points;
}

/** The section's own text blocks as points; when they have none, its sub-sections' in order. */
function pointsOf(section: Section): string[] {
  const own = section.blocks.flatMap((block) => (block.type === "text" ? toBullets(block.text) : []));
  return own.length > 0 ? own : section.children.flatMap(pointsOf);
}

function allSections(sections: Section[]): Section[] {
  return sections.flatMap((section) => [section, ...allSections(section.children)]);
}

/** The first section whose heading fits the first pattern that any heading fits. */
function findSection(sections: Section[], patterns: RegExp[]): Section | undefined {
  for (const pattern of patterns) {
    const found = sections.find((section) => pattern.test(plainText(section.title).trim()));
    if (found) return found;
  }
  return undefined;
}

/**
 * The parts of the report a defense talks about, in its order, each with the
 * headings that hold it across the formats' outlines (outlines.ts,
 * outlines-tu.ts): the first heading to fit, tried pattern by pattern.
 */
const parts: { title: string; patterns: RegExp[] }[] = [
  {
    title: "Problem statement",
    patterns: [/problem (statement|definition)|statement of (the )?problem/i, /^background/i],
  },
  { title: "Objectives", patterns: [/objectives?$/i] },
  { title: "Methodology", patterns: [/methodolog/i, /implementation approach/i] },
];
const closingParts: { title: string; patterns: RegExp[] }[] = [
  { title: "Results", patterns: [/^results?\b|result analysis|test reports?$/i, /\bresults?\b/i] },
  { title: "Conclusion", patterns: [/^conclusion$/i, /^conclusions$/i, /conclusion/i] },
  { title: "Future work", patterns: [/recommendation|future/i] },
];

/** A picture counts as a diagram when its caption says so (a screenshot doesn't). */
const diagramCaption = /diagram|\bdfd\b|\berd?\b|architecture|flow ?chart|schema|uml/i;

/** Most appendix screenshots that become slides: a defense shows a few screens, not the whole appendix. */
export const screenshotSlides = 6;

/** The appendix's own sections (the report's APPENDIX and what is under it), found by heading. */
function appendixSections(sections: Section[]): Section[] {
  return sections
    .filter((section) => /^appendi(x|ces)\b/i.test(plainText(section.title).trim()))
    .flatMap((section) => allSections([section]));
}

/**
 * The figures a defense shows: the drawn diagrams, pictures of diagrams, Gantt charts with tasks, and the
 * appendix's screenshots (pictures that aren't diagrams), at most `screenshotSlides` of them.
 */
export function figuresOf(sections: Section[]) {
  const diagrams: { block: FigureBlock; section: Section }[] = [];
  const gantts: { block: FigureBlock; section: Section }[] = [];
  const screenshots: { block: FigureBlock; section: Section }[] = [];
  const inAppendix = new Set(appendixSections(sections));
  for (const section of allSections(sections)) {
    for (const block of section.blocks) {
      if (block.type !== "figure") continue;
      if (block.gantt) {
        if (block.gantt.tasks.length > 0) gantts.push({ block, section });
      } else if (figureDrawn(block) || (block.imageId && diagramCaption.test(`${block.caption} ${section.title}`))) {
        diagrams.push({ block, section });
      } else if (block.imageId && inAppendix.has(section) && screenshots.length < screenshotSlides) {
        screenshots.push({ block, section });
      }
    }
  }
  return { diagrams, gantts, screenshots };
}

/** A part's points as slides: `pointsPerSlide` to a slide, at most `slidesPerPart`; an empty part is one empty slide. */
function pointSlides(title: string, points: string[]): Slide[] {
  const kept = points.slice(0, pointsPerSlide * slidesPerPart);
  const slides: Slide[] = [];
  for (let start = 0; start === 0 || start < kept.length; start += pointsPerSlide) {
    slides.push({
      id: newId(),
      layout: "points",
      title: start === 0 ? title : `${title} (continued)`,
      points: kept.slice(start, start + pointsPerSlide),
    });
  }
  return slides;
}

/** The title slide's lines under the project's name: who presents, the supervisor, the college and the university. */
export function titleLines(doc: ProjectDoc): string[] {
  const { details } = doc;
  const names = studentsInOrder(details.students)
    .map((student) => student.name.trim())
    .filter(Boolean);
  const university = universities[details.university];
  const college = [details.college.trim(), details.collegeAddress.trim()].filter(Boolean).join(", ");
  return [
    names.length > 0 ? `Presented by ${names.join(", ")}` : "",
    details.supervisor.trim() ? `Supervised by ${details.supervisor.trim()}` : "",
    college,
    `${university.name}, ${university.programme}`,
  ].filter(Boolean);
}

export function newSlide(layout: SlideLayout = "points"): Slide {
  const slide: Slide = { id: newId(), layout, title: "", points: [] };
  if (layout === "columns") slide.columns = [emptyColumn(), emptyColumn()];
  if (layout === "title") {
    slide.kicker = "";
    slide.by = [];
    slide.to = [];
  }
  if (layout === "stat") slide.value = "";
  if (layout === "end") slide.title = "Thank you";
  if (hasPicture(layout)) slide.image = { alt: "" };
  return slide;
}

const emptyColumn = (): SlideColumn => ({ title: "", points: [] });

/** A slide's two columns, empty ones filled in (a slide switched to two columns has none yet). */
export function columnsOf(slide: Slide): [SlideColumn, SlideColumn] {
  return [slide.columns?.[0] ?? emptyColumn(), slide.columns?.[1] ?? emptyColumn()];
}

export type SlidePatch = Partial<Omit<Slide, "id">>;

/** A picture slide's picture, with the empty one a slide switched to a picture layout doesn't have yet. */
export const imageOf = (slide: Slide): NonNullable<Slide["image"]> => slide.image ?? { alt: "" };

/** The ids of the stored images a presentation's slides show, each once: what must survive pruning (storage.ts). */
export function presentationImageIds(presentation: { slides: Slide[] }): string[] {
  const ids = new Set<string>();
  for (const slide of presentation.slides) if (slide.image?.id) ids.add(slide.image.id);
  return [...ids];
}

const clampLines = (lines: string[], most: number, longest: number) =>
  lines.slice(0, most).map((line) => line.slice(0, longest));

function clampPatch(change: SlidePatch): SlidePatch {
  const clamped: SlidePatch = { ...change };
  if (change.title !== undefined) clamped.title = change.title.slice(0, slideLimits.title);
  if (change.points) clamped.points = clampLines(change.points, slideLimits.points, slideLimits.point);
  if (change.notes !== undefined) clamped.notes = change.notes.slice(0, slideLimits.notes);
  if (change.kicker !== undefined) clamped.kicker = change.kicker.slice(0, slideLimits.kicker);
  if (change.by) clamped.by = clampLines(change.by, slideLimits.people, slideLimits.person);
  if (change.to) clamped.to = clampLines(change.to, slideLimits.people, slideLimits.person);
  if (change.value !== undefined) clamped.value = change.value.slice(0, slideLimits.value);
  if (change.pointsShare !== undefined) clamped.pointsShare = snapPointsShare(change.pointsShare);
  if (change.image) {
    const { credit, source, ...image } = change.image;
    clamped.image = { ...image, alt: image.alt.slice(0, slideLimits.alt) };
    if (credit) clamped.image.credit = credit.slice(0, slideLimits.credit);
    // A source cut short would no longer be a link, so one that's too long is left out.
    if (source && source.length <= slideLimits.source && /^https?:\/\//i.test(source) && URL.canParse(source))
      clamped.image.source = source;
  }
  if (change.columns) {
    clamped.columns = change.columns.slice(0, 2).map((column) => ({
      title: column.title.slice(0, slideLimits.title),
      points: clampLines(column.points, slideLimits.points, slideLimits.point),
    }));
  }
  return clamped;
}

/** A new presentation of the student's own: a title slide, an empty points slide and a closing one. */
/** A presentation of the student's own, with its own id: these slides, or a title, a points and a closing slide. */
export function newPresentation(
  slides: Slide[] = [newSlide("title"), newSlide("points"), newSlide("end")],
): Presentation & { id: string } {
  return { version: 1, id: newId(), slides, updatedAt: new Date().toISOString() };
}

export type ReportFigure = { id: string; title: string; group: "Diagrams" | "Gantt charts" | "Appendix screenshots" };

/** The figures slidesFromReport would make slides of, in their slides' order, for the student to choose from. */
export function reportFigures(doc: ProjectDoc): ReportFigure[] {
  const { diagrams, gantts, screenshots } = figuresOf(doc.sections);
  const named = (list: typeof diagrams, group: ReportFigure["group"], fallback: (section: Section) => string) =>
    list.map(({ block, section }) => ({
      id: block.id,
      title: plainText(block.caption).trim() || fallback(section),
      group,
    }));
  return [
    ...named(diagrams, "Diagrams", (section) => plainText(section.title).trim()),
    ...named(gantts, "Gantt charts", () => "Gantt chart"),
    ...named(screenshots, "Appendix screenshots", () => "Screenshot"),
  ];
}

/**
 * A deck built from the report: see the comment at the top. `figures` (ids of the report's figure blocks) limits
 * which figures get a slide; without it, all of them do.
 */
export function slidesFromReport(doc: ProjectDoc, options: { figures?: ReadonlySet<string> } = {}): Deck {
  const chosen = (id: string) => !options.figures || options.figures.has(id);
  const sections = allSections(doc.sections);
  const slides: Slide[] = [
    {
      id: newId(),
      layout: "title",
      title: plainText(doc.details.title).trim() || "Your project's title",
      points: titleLines(doc),
    },
  ];
  const used = new Set<string>();
  const addPart = ({ title, patterns }: { title: string; patterns: RegExp[] }) => {
    const section = findSection(
      sections.filter((each) => !used.has(each.id)),
      patterns,
    );
    if (!section) return;
    used.add(section.id);
    slides.push(...pointSlides(title, pointsOf(section)));
  };
  parts.forEach(addPart);
  const { diagrams, gantts, screenshots } = figuresOf(doc.sections);
  for (const { block, section } of diagrams.filter(({ block }) => chosen(block.id))) {
    const title = plainText(block.caption).trim() || plainText(section.title).trim();
    slides.push({ id: newId(), layout: "figure", title, points: [], figureId: block.id });
  }
  for (const { block } of gantts.filter(({ block }) => chosen(block.id))) {
    const title = plainText(block.caption).trim() || "Gantt chart";
    slides.push({ id: newId(), layout: "gantt", title, points: [], figureId: block.id });
  }
  closingParts.forEach(addPart);
  for (const { block } of screenshots.filter(({ block }) => chosen(block.id))) {
    const title = plainText(block.caption).trim() || "Screenshot";
    slides.push({ id: newId(), layout: "figure", title, points: [], figureId: block.id });
  }
  slides.push({ id: newId(), layout: "end", title: "Thank you", points: ["Questions?"] });
  const now = new Date().toISOString();
  return { version: 1, slides, builtFrom: doc.updatedAt, updatedAt: now };
}

/** The report's figure a slide shows, or undefined when it's gone from the report (or the slide shows none). */
export function figureOfSlide(doc: ProjectDoc, slide: Slide): FigureBlock | undefined {
  if (!slide.figureId) return undefined;
  for (const section of allSections(doc.sections)) {
    for (const block of section.blocks) if (block.type === "figure" && block.id === slide.figureId) return block;
  }
  return undefined;
}

/** Edits to a deck's slides; each returns new slides. */
export const slideEdits = {
  move(slides: Slide[], id: string, direction: -1 | 1): Slide[] {
    const index = slides.findIndex((slide) => slide.id === id);
    const to = index + direction;
    if (index < 0 || to < 0 || to >= slides.length) return slides;
    const next = [...slides];
    [next[index], next[to]] = [next[to], next[index]];
    return next;
  },
  /**
   * Moves a slide to just before `beforeId`, or to the end when that's null (dragging a thumbnail). Unchanged when
   * either isn't found or the slide would land where it is.
   */
  moveTo(slides: Slide[], id: string, beforeId: string | null): Slide[] {
    const moving = slides.find((slide) => slide.id === id);
    if (!moving || id === beforeId) return slides;
    const rest = slides.filter((slide) => slide.id !== id);
    const at = beforeId === null ? rest.length : rest.findIndex((slide) => slide.id === beforeId);
    if (at < 0) return slides;
    const next = [...rest.slice(0, at), moving, ...rest.slice(at)];
    return next.every((slide, index) => slide === slides[index]) ? slides : next;
  },
  /**
   * A copy of a slide just after it, under `copyId` (made before, so an updater run twice makes the same copy). Its
   * picture, if any, is shared: stored once.
   */
  duplicate(slides: Slide[], id: string, copyId: string = newId()): Slide[] {
    const index = slides.findIndex((slide) => slide.id === id);
    if (index < 0) return slides;
    const copy: Slide = { ...structuredClone(slides[index]), id: copyId };
    return [...slides.slice(0, index + 1), copy, ...slides.slice(index + 1)];
  },
  /** A new empty points slide after `afterId` (at the end when it's not found). */
  add(slides: Slide[], afterId: string | null, slide: Slide = newSlide()): Slide[] {
    const index = afterId ? slides.findIndex((each) => each.id === afterId) : -1;
    const at = index < 0 ? slides.length : index + 1;
    return [...slides.slice(0, at), slide, ...slides.slice(at)];
  },
  remove(slides: Slide[], id: string): Slide[] {
    return slides.filter((slide) => slide.id !== id);
  },
  /** Changes a slide's fields, clamped to what a saved deck allows. */
  patch(slides: Slide[], id: string, change: SlidePatch): Slide[] {
    const clamped = clampPatch(change);
    return slides.map((slide) => (slide.id === id ? { ...slide, ...clamped } : slide));
  },
};

/** Points as the editor's box shows them, one a line, and back (blank lines dropped, each trimmed). */
export const pointsText = (points: string[]) => points.join("\n");
export const pointsFromText = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s+/, "").trim())
    .filter(Boolean);

/*
 * How a slide looks, shared by the editor's preview, the printed PDF
 * (components/project-docs/slide-view.tsx) and PowerPoint (slides-pptx.ts):
 * 16:9 at PowerPoint's wide size, positions in inches. The site's look: warm
 * paper, ink text, a hairline frame with crop marks, small mono labels, square
 * bullets and the landing's highlighter behind the project's name.
 */
export const slideDesign = {
  width: 13.333,
  height: 7.5,
  /** The hairline frame's inset from the edge, and its crop marks' length. */
  frame: 0.4,
  tick: 0.14,
  /** Bold's band across the top, and Grid's bar down the left side (inches). */
  band: 0.22,
  bar: { x: 0.4, w: 0.1 },
  /** Editorial's rules: under the labels, and at the foot. */
  rules: { top: 1.05, foot: 6.9 },
  /** The left edge of the text, and its width. */
  left: 0.9,
  textWidth: 11.533,
  /** The mono labels on top (the project's name, the slide's number). */
  label: { y: 0.72, h: 0.3, size: 10 },
  title: { y: 1.08, h: 0.95, size: 30 },
  /** Points, figures and the Gantt chart sit in this box. */
  body: { y: 2.25, h: 4.55 },
  /** The title slide: the line above the title, the title, the lines under it and the Presented by / to row. */
  cover: {
    kicker: { y: 1.7, h: 0.35, size: 12 },
    hero: { y: 2.15, h: 1.9, size: 40 },
    lines: { y: 4.3, h: 2.3, short: 0.85, size: 16 },
    people: { y: 5.25, labelH: 0.3, labelSize: 10, gap: 0.05, h: 1.25 },
  },
  /** The closing slide's title box (the screen and PowerPoint both place it by hand). */
  end: { title: { y: 2.4, h: 1.4 } },
  /** Campus's strip across the top, and the rules under a title: Campus's short one and Split's full-width one. */
  header: 1.0,
  titleRule: { y: 2.07, short: { w: 1.2, h: 0.06 }, full: { h: 0.04 } },
  /** A section break: an accent bar, the section's name, the lines under it. */
  section: {
    bar: { y: 2.55, w: 1.2, h: 0.09 },
    title: { y: 2.8, h: 1.45, size: 44 },
    lines: { y: 4.4, h: 1.8, size: 20 },
  },
  /** Two columns in the body, each a heading, a rule under it and points. */
  columns: { gap: 0.6, head: { h: 0.55, size: 20 }, rule: 0.62, points: 0.85 },
  /** A big number under the title, and the lines under it. */
  stat: { value: { y: 2.25, h: 2.25 }, lines: { y: 4.75, h: 1.9, size: 20 } },
  /** A quote: the opening mark, the words (centred in their box), who said it. */
  quote: { mark: { y: 1.15, h: 1.2, size: 110 }, text: { y: 2.25, h: 2.85 }, by: { y: 5.35, h: 0.9, size: 16 } },
  /** Picture and text: the points take `points` of the width on the left, the picture the rest, after the gap. */
  picture: { points: 0.45, gap: 0.5 },
  /** The credit line of a picture found by search: under the picture (picture and text), or on the band's right edge (full picture). */
  credit: { h: 0.3, size: 9, bandWidth: 3.6 },
  /** Full picture: the picture covers the slide, the title sits on a band of paper across the bottom. */
  photo: { band: { h: 1.5 }, size: 30 },
  /** A table fills the body: its cells keep `pad` of space on the right, and no row is taller than `rowH`. */
  table: { pad: 0.3, rowH: 0.62 },
  /**
   * A timeline: a line across the text at `line.y`, a dot on it for each step (`ring` of paper round it), the "when"
   * above it and the "what" below it, each in a box a step's share of the text wide, less `gap` on each side.
   */
  timeline: {
    line: { y: 4.1 },
    dot: 0.18,
    ring: 0.05,
    when: { y: 3.3, h: 0.55 },
    what: { y: 4.5, h: 2.2 },
    gap: 0.1,
  },
} as const;

/** Whether a slide shows a picture's credit: it has the picture and the credit that came with it. */
export const creditShown = (slide: Slide) => Boolean(slide.image?.id && slide.image.credit);

/**
 * Picture and text: how far the line between the points and the picture moves, as the points' share of the text
 * width, in steps. At the ends the picture takes about a third or about two thirds of the slide.
 */
export const pictureSplit = { min: 0.3, max: 0.65, step: 0.05 } as const;

/** A share of the width, on the split's steps and within its ends. */
export function snapPointsShare(share: number): number {
  if (!Number.isFinite(share)) return slideDesign.picture.points;
  const { min, max, step } = pictureSplit;
  const snapped = Math.round(share / step) * step;
  return Math.round(Math.min(max, Math.max(min, snapped)) * 100) / 100;
}

/** The points' share on a picture slide: the student's split, else the design's. */
export const pointsShareOf = (slide: Pick<Slide, "pointsShare">) =>
  slide.pointsShare === undefined ? slideDesign.picture.points : snapPointsShare(slide.pointsShare);

/** Picture and text: the points' box and the picture's box in the body (inches, from the slide's corner). */
export function pictureBoxesFor(share: number = slideDesign.picture.points) {
  const { textWidth: width, left: x, body, picture } = slideDesign;
  const pointsW = width * share;
  const imageX = x + pointsW + picture.gap;
  return {
    points: { x, y: body.y, w: pointsW, h: body.h },
    image: { x: imageX, y: body.y, w: x + width - imageX, h: body.h },
  };
}

/** The design's own split (the screen's CSS starts from it). */
export const pictureBoxes = pictureBoxesFor();

/** Each column's width on a two-column slide (inches). */
export const columnWidth = (slideDesign.textWidth - slideDesign.columns.gap) / 2;

/** Points' size in a column: half the width wraps twice as soon, so it steps down sooner than pointsSize. */
export function columnPointsSize(points: string[], widthScale = 1): number {
  const characters = (points.join(" ").length + points.length * 20) * widthScale;
  if (characters > 450) return 14;
  if (characters > 330) return 16;
  return 18;
}

/** Points' size beside a picture: as in a column at the design's split, stepping down sooner as the points narrow. */
export function picturePointsSize(slide: Pick<Slide, "points" | "pointsShare">): number {
  return columnPointsSize(slide.points, Math.max(1, slideDesign.picture.points / pointsShareOf(slide)));
}

/** A big number's size in points: shorter numbers get bigger. */
export function statSize(value: string): number {
  const length = value.trim().length;
  if (length <= 5) return 120;
  if (length <= 9) return 96;
  return 72;
}

/**
 * A title broken into lines that fit a box, for the PowerPoint file, where the
 * highlight is drawn as a box behind each line. `measure` gives a line's width
 * in inches at a size in points. The size steps down by 2 points from `size`
 * until the lines fit the box's height, but not below `min`. A word wider than
 * the box sits on a line of its own.
 */
export function fitTitleLines(
  text: string,
  box: { w: number; h: number; size: number; min: number; lineHeight: number },
  measure: (line: string, size: number) => number,
): { size: number; lines: string[] } {
  const words = text.split(/\s+/).filter(Boolean);
  const linesAt = (size: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, size) > box.w) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  let size = box.size;
  let lines = linesAt(size);
  while (size - 2 >= box.min && (lines.length * size * box.lineHeight) / 72 > box.h) {
    size -= 2;
    lines = linesAt(size);
  }
  return { size, lines };
}

/** A quote's size in points: longer quotes get smaller. */
export function quoteSize(text: string): number {
  const length = text.trim().length;
  if (length <= 110) return 32;
  if (length <= 200) return 26;
  return 22;
}

/** Presented by / to names' size: smaller when there are many. */
export const peopleSize = (count: number) => (count > 4 ? 12 : 14);

/** The title slide's line above the title: its own, or the deck's default ("Project defense"). */
export const kickerOf = (slide: Slide, fallback: string) => slide.kicker?.trim() || fallback;

/** Whether a title slide has a Presented by / to row. */
export const hasPeople = (slide: Slide) => (slide.by?.length ?? 0) > 0 || (slide.to?.length ?? 0) > 0;

/** WCAG relative luminance of a colour given as six hex digits. */
function luminance(color: string) {
  const [r, g, b] = [0, 2, 4].map((at) => {
    const channel = parseInt(color.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours (six hex digits, no "#"): 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const papers: Record<SlideTheme["paper"], Palette> = {
  light: { paper: "F5F5F0", ink: "27272A", soft: "3F3F46", muted: "67676F", line: "D6D6CF" },
  dark: { paper: "18181B", ink: "F4F4F5", soft: "D4D4D8", muted: "A1A1AA", line: "3F3F46" },
};

/**
 * The colours of a deck under its theme. `markInk` is the text drawn on the
 * highlight (dark or white, whichever reads better on it), and `bullet` is the
 * highlight when it shows against the paper (the style's own, if it has one),
 * else the ink.
 */
export function deckColors(theme: SlideTheme = defaultTheme) {
  const base = { ...papers[theme.paper], ...lookOf(theme).palette?.[theme.paper] };
  const { mark } = theme;
  const markInk = contrastRatio(mark, "27272A") >= contrastRatio(mark, "FFFFFF") ? "27272A" : "FFFFFF";
  const bullet = contrastRatio(mark, base.paper) >= 3 ? mark : base.ink;
  // Campus's strip across the top stays darker than the page: the ink on light paper, a raised grey on dark (the ink
  // there is near white, and a white bar on a dark deck reads as a browser's toolbar).
  const strip =
    theme.paper === "dark" ? { strip: base.line, stripInk: base.soft } : { strip: base.ink, stripInk: base.paper };
  return { ...base, mark, markInk, bullet, ...strip };
}

/**
 * The colours one slide is drawn in, and whether its title sits on the
 * highlight: the deck's, except on a slide its style fills with the accent
 * colour (Bold's title, section and closing slides), where everything is in
 * the accent's ink, and no highlight.
 */
export function slideColors(theme: SlideTheme | undefined, layout: SlideLayout) {
  const colors = deckColors(theme);
  const look = lookOf(theme);
  if (!filledSlide(look, layout)) return { ...colors, highlight: look.highlight };
  const ink = colors.markInk;
  return {
    ...colors,
    paper: colors.mark,
    ink,
    soft: ink,
    muted: ink,
    line: ink,
    bullet: ink,
    highlight: false,
  };
}

/** Points' text size in points: smaller as there are more words, so a full slide still fits. */
export function pointsSize(points: string[]): number {
  const characters = points.join(" ").length + points.length * 20;
  if (characters > 900) return 14;
  if (characters > 700) return 16;
  if (characters > 500) return 18;
  return 20;
}

/** A figure's size fitted into a box, keeping its shape (inches, centred: x and y are offsets in the box). */
export function fitInto(width: number, height: number, box: { w: number; h: number }) {
  const scale = Math.min(box.w / width, box.h / height);
  const w = width * scale;
  const h = height * scale;
  return { x: (box.w - w) / 2, y: (box.h - h) / 2, w, h };
}

/** "campus-lost-and-found-slides.pptx" from a title ("presentation-slides.pptx" with none). */
export function slidesFileName(title: string, extension: string, fallback = "project") {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || fallback}-slides.${extension}`;
}

/** "campus-lost-and-found-slides.pptx" from the project's title. */
export const deckFileName = (doc: ProjectDoc, extension: string) =>
  slidesFileName(plainText(doc.details.title), extension);

/** A presentation's name: its title slide's title, as the label on its slides and its file's name. */
export function presentationName(slides: Slide[]): string {
  return slides.find((slide) => slide.layout === "title")?.title.trim() ?? "";
}

/**
 * A Gantt chart's row height (inches) and text size (points) on a slide: the
 * rows (and the header) share the body's height, up to 0.42in each, with a
 * little room left for the lines between them.
 */
export function ganttSizes(rows: number) {
  const rowH = Math.min(0.42, (slideDesign.body.h - 0.1) / (rows + 1));
  const size = Math.max(7, Math.min(13, Math.round(rowH * 72 * 0.5)));
  return { rowH, size };
}

/** Most rows (the header counts as one) and columns a table slide shows: more can't be read from the back of a room. */
export const tableLimits = { rows: 10, columns: 6 } as const;
/** Most steps a timeline slide shows. */
export const timelineLimit = 7;

/** A line split into its cells at "|", trimmed; a "|" at either end (as in a markdown table) adds no empty cell. */
const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

/** Every row of a table's lines, uncapped: blank lines and markdown's "---|---" divider are not rows. */
function tableRows(points: string[]): string[][] {
  return points
    .map(cellsOf)
    .filter((cells) => cells.some(Boolean) && !cells.every((cell) => /^:?-{2,}:?$/.test(cell) || cell === ""));
}

/**
 * A table slide's table from its points: each line is a row with its cells split at "|" (a line without one is a row
 * of one cell), the first is the header. At most `tableLimits` rows and columns are kept (the rest are left off the
 * slide, and the form says so), and shorter rows are padded with empty cells so every row is as wide as the widest.
 */
export function tableOf(points: string[]): { head: string[]; rows: string[][]; columns: number } {
  const all = tableRows(points).slice(0, tableLimits.rows);
  const columns = Math.min(tableLimits.columns, Math.max(0, ...all.map((row) => row.length)));
  const fit = (row: string[]) => Array.from({ length: columns }, (_, at) => row[at] ?? "");
  const [head = [], ...rows] = all.map(fit);
  return { head, rows, columns };
}

/** Whether a table's lines have more than the slide shows (rows past the tenth, cells past the sixth). */
export function tableCut(points: string[]) {
  const all = tableRows(points);
  return all.length > tableLimits.rows || all.some((row) => row.length > tableLimits.columns);
}

/** A number in a cell: "12.5", "45%", "Rs 3,000", "-4", "3 kWh". */
const numberCell = /^(?:rs\.?|npr|inr|usd|[$€£₹])?\s*[-+−]?\d[\d,]*(?:\.\d+)?\s*(?:%|[a-z/²³]{1,7})?$/i;

/** Whether a table's column (from 0) is all numbers under its header, so it's aligned to the right: empty cells don't count. */
export function numericColumn(table: { rows: string[][] }, column: number): boolean {
  const cells = table.rows.map((row) => row[column]?.trim() ?? "").filter(Boolean);
  return cells.length > 0 && cells.every((cell) => numberCell.test(cell));
}

/**
 * A table's row height (inches) and text size (points) for `rowCount` rows (the header counts): the rows share the
 * body's height, up to `slideDesign.table.rowH` each, and the text steps down as the rows grow in number.
 */
export function tableSizes(rowCount: number) {
  const rows = Math.max(1, Math.min(rowCount, tableLimits.rows));
  const rowH = Math.min(slideDesign.table.rowH, slideDesign.body.h / rows);
  const size = rows <= 4 ? 18 : rows <= 6 ? 16 : rows <= 8 ? 14 : 12;
  return { rowH, size };
}

/** Every step of a timeline's lines, uncapped: each is "when | what", or only a "what" without a "|". */
function timelineSteps(points: string[]) {
  return points
    .map((line) => {
      const at = line.indexOf("|");
      return at < 0
        ? { when: "", what: line.trim() }
        : { when: line.slice(0, at).trim(), what: line.slice(at + 1).trim() };
    })
    .filter((step) => step.when || step.what);
}

/** A timeline slide's steps from its points, at most `timelineLimit` of them. */
export const timelineOf = (points: string[]) => timelineSteps(points).slice(0, timelineLimit);

/** Whether a timeline's lines have more steps than the slide shows. */
export const timelineCut = (points: string[]) => timelineSteps(points).length > timelineLimit;

/** A timeline's text sizes in points for `steps` steps: each step's share of the width gets narrower, so the text steps down. */
export function timelineSizes(steps: number) {
  const what = steps <= 4 ? 16 : steps <= 5 ? 14 : steps <= 6 ? 13 : 12;
  return { what, when: what - 2 };
}

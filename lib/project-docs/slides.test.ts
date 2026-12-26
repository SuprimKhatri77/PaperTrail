import { describe, expect, test } from "bun:test";

import { defaultGantt } from "./gantt";
import { figureBlock, newStudent, type ProjectDoc, type Section, textBlock } from "./model";
import { newDoc } from "./outlines";
import {
  columnsOf,
  pictureBoxes,
  pictureBoxesFor,
  picturePointsSize,
  pictureSplit,
  pointsShareOf,
  snapPointsShare,
  contrastRatio,
  deckColors,
  defaultTheme,
  deckSchema,
  hasPeople,
  hasTitleBox,
  imageOf,
  kickerOf,
  lookOf,
  slideColors,
  newPresentation,
  newSlide,
  type Slide,
  type SlideLayout,
  presentationImageIds,
  presentationName,
  presentationSchema,
  slideLayouts,
  slideLimits,
  slideStyles,
  slidesFileName,
  splitBlockHeight,
  splitCover,
  styleLooks,
  statSize,
  figureOfSlide,
  gallerySlides,
  fitTitleLines,
  pointsFromText,
  pointsPerSlide,
  reportFigures,
  slideEdits,
  slidesFromReport,
  splitSentences,
  toBullets,
  trimPoint,
  numericColumn,
  slideDesign,
  tableCut,
  tableLimits,
  tableOf,
  tableSizes,
  textLayouts,
  timelineCut,
  timelineLimit,
  timelineOf,
  timelineSizes,
} from "./slides";

/** Fills the first section with this title (anywhere in the outline) with one text block. */
function write(doc: ProjectDoc, title: string, text: string): ProjectDoc {
  let done = false;
  const fill = (sections: Section[]): Section[] =>
    sections.map((section) => {
      if (!done && section.title === title) {
        done = true;
        return { ...section, blocks: [textBlock(text), ...section.blocks.filter((block) => block.type !== "text")] };
      }
      return { ...section, children: fill(section.children) };
    });
  const sections = fill(doc.sections);
  if (!done) throw new Error(`No section "${title}"`);
  return { ...doc, sections };
}

function report(): ProjectDoc {
  const doc = newDoc("report");
  return {
    ...doc,
    details: {
      ...doc.details,
      title: "Campus **Lost** and Found",
      college: "Test College",
      collegeAddress: "Pokhara",
      supervisor: "Ram Sharma",
      students: [
        { ...newStudent(), name: "Sita Thapa" },
        { ...newStudent(), name: "Asha Rai" },
        { ...newStudent(), name: "" },
      ],
    },
  };
}

describe("sentences and points", () => {
  test("a paragraph splits into its sentences, not after abbreviations, initials or inside numbers", () => {
    expect(
      splitSentences(
        "Students lose things, e.g. phones. Dr. Rai agreed! It costs 2.5 lakh. Why? J. K. Rowling wrote it.",
      ),
    ).toEqual([
      "Students lose things, e.g. phones.",
      "Dr. Rai agreed!",
      "It costs 2.5 lakh.",
      "Why?",
      "J. K. Rowling wrote it.",
    ]);
    expect(splitSentences("lower case. after a stop stays together")).toEqual([
      "lower case. after a stop stays together",
    ]);
  });

  test("a point loses its full stop and is cut after a comma, or at the word limit, with an ellipsis", () => {
    expect(trimPoint("  Keep   it short.  ")).toBe("Keep it short");
    expect(trimPoint("Ends with a question?")).toBe("Ends with a question?");
    expect(trimPoint("Wait for it...")).toBe("Wait for it...");
    expect(trimPoint("one two three four, five six seven eight nine ten", 8)).toBe("one two three four…");
    expect(trimPoint("one two three four five six seven eight nine ten", 8)).toBe(
      "one two three four five six seven eight…",
    );
    // A comma too early (in the first third) isn't a good place to cut.
    expect(trimPoint("one, two three four five six seven eight nine", 6)).toBe("one, two three four five six…");
  });

  test("list items are points, paragraphs give one per sentence, marks go and empty items are dropped", () => {
    expect(toBullets("**Context:** students lose things. Nobody finds them.\n- Phones\n- \n1. *ID* cards")).toEqual([
      "Context: students lose things",
      "Nobody finds them",
      "Phones",
      "ID cards",
    ]);
    expect(toBullets("")).toEqual([]);
  });

  test("the editor's box: one point a line, bullets and blank lines dropped", () => {
    expect(pointsFromText("- First\n\n  Second  \n• Third\n")).toEqual(["First", "Second", "Third"]);
  });
});

describe("slides from the report", () => {
  test("a title slide, the parts a defense covers, the diagrams, the Gantt chart and a thank-you", () => {
    let doc = report();
    doc = write(doc, "Problem Definition", "Items get lost on campus. Owners never get them back.");
    doc = write(doc, "Project Objectives", "- To list found items\n- To notify owners");
    doc = write(doc, "Implementation Approaches", "We used the agile model.");
    doc = write(doc, "Test Reports", "All 24 tests passed.");
    doc = write(doc, "Conclusion", "The system works.");
    doc = write(doc, "Recommendation", "Add a mobile app.");
    const deck = slidesFromReport(doc);
    expect(deckSchema.safeParse(deck).success).toBe(true);
    expect(deck.builtFrom).toBe(doc.updatedAt);
    expect(deck.slides.map((slide) => [slide.layout, slide.title])).toEqual([
      ["title", "Campus Lost and Found"],
      ["points", "Problem statement"],
      ["points", "Objectives"],
      ["points", "Methodology"],
      // The outline's use case diagram is drawn from its lists; the empty pictures (ER, architecture) aren't shown.
      ["figure", "Use Case Diagram"],
      ["gantt", "Gantt Chart"],
      ["points", "Results"],
      ["points", "Conclusion"],
      ["points", "Future work"],
      ["end", "Thank you"],
    ]);
    const [title, problem, objectives] = deck.slides;
    // Students A to Z, the unnamed one left out.
    expect(title.points).toEqual([
      "Presented by Asha Rai, Sita Thapa",
      "Supervised by Ram Sharma",
      "Test College, Pokhara",
      "Pokhara University, BCA",
    ]);
    expect(problem.points).toEqual(["Items get lost on campus", "Owners never get them back"]);
    expect(objectives.points).toEqual(["To list found items", "To notify owners"]);
    const figure = deck.slides.find((slide) => slide.layout === "figure");
    expect(figure && figureOfSlide(doc, figure)?.diagram?.kind).toBe("useCase");
  });

  test("a chapter with no writing of its own takes its sub-sections'; long parts go on two slides at most", () => {
    let doc = report();
    doc = write(doc, "User Documentation", "One. Two. Three.");
    const many = Array.from({ length: 20 }, (_, index) => `- Objective ${index + 1}`).join("\n");
    doc = write(doc, "Project Objectives", many);
    const deck = slidesFromReport(doc);
    const results = deck.slides.find((slide) => slide.title === "Results");
    // "Results and Discussion" leads in with nothing; its parts have the writing.
    expect(results?.points).toEqual(["One", "Two", "Three"]);
    const objectives = deck.slides.filter((slide) => slide.title.startsWith("Objectives"));
    expect(objectives.map((slide) => [slide.title, slide.points.length])).toEqual([
      ["Objectives", pointsPerSlide],
      ["Objectives (continued)", pointsPerSlide],
    ]);
  });

  test("pictures count when their caption names a diagram; screenshots and empty Gantt charts don't", () => {
    const doc = report();
    const pictures: Section = {
      id: "pictures",
      title: "Extras",
      blocks: [
        { ...figureBlock("Level 1 DFD"), imageId: "img-1" },
        { ...figureBlock("Login screen"), imageId: "img-2" },
        { ...figureBlock("Empty plan"), gantt: { ...defaultGantt(), tasks: [] } },
      ],
      children: [],
    };
    const deck = slidesFromReport({ ...doc, sections: [...doc.sections, pictures] });
    const titles = deck.slides.filter((slide) => slide.figureId).map((slide) => slide.title);
    expect(titles).toContain("Level 1 DFD");
    expect(titles).not.toContain("Login screen");
    expect(titles).not.toContain("Empty plan");
  });

  test("the appendix's screenshots become figure slides before the closing slides, at most screenshotSlides", () => {
    const doc = report();
    const shots = (count: number, caption = "Screen") =>
      Array.from({ length: count }, (_, at) => ({
        ...figureBlock(caption ? `${caption} ${at + 1}` : ""),
        imageId: `s${at}`,
      }));
    const appendix: Section = {
      id: "appendix",
      title: "APPENDIX",
      blocks: [],
      children: [
        {
          id: "shots",
          title: "Screenshots",
          blocks: [...shots(7), { ...figureBlock(""), imageId: "bare" }],
          children: [],
        },
      ],
    };
    const elsewhere: Section = {
      id: "body",
      title: "Chapter",
      blocks: [{ ...figureBlock("Login screen"), imageId: "x" }],
      children: [],
    };
    const deck = slidesFromReport({ ...doc, sections: [...doc.sections, elsewhere, appendix] });
    const titles = deck.slides.map((slide) => slide.title);
    const first = titles.indexOf("Screen 1");
    expect(titles.slice(first, first + 6)).toEqual([
      "Screen 1",
      "Screen 2",
      "Screen 3",
      "Screen 4",
      "Screen 5",
      "Screen 6",
    ]);
    expect(titles).not.toContain("Screen 7");
    expect(titles).not.toContain("Login screen");
    expect(titles.slice(-2)).toEqual(["Screen 6", "Thank you"]);
    expect(deck.slides.find((slide) => slide.title === "Screen 1")?.layout).toBe("figure");

    // A caption left empty falls back to "Screenshot".
    const bare = {
      ...appendix,
      children: [{ ...appendix.children[0], blocks: [{ ...figureBlock(""), imageId: "bare" }] }],
    };
    expect(slidesFromReport({ ...doc, sections: [...doc.sections, bare] }).slides.at(-2)?.title).toBe("Screenshot");
  });

  test("only the chosen figures get slides", () => {
    const doc = report();
    const diagram = { ...figureBlock("Level 1 DFD"), imageId: "a" };
    const shot = { ...figureBlock("Home screen"), imageId: "b" };
    const sections: Section[] = [
      { id: "x", title: "Design", blocks: [diagram], children: [] },
      { id: "app", title: "APPENDIX", blocks: [shot], children: [] },
    ];
    const full = { ...doc, sections: [...doc.sections, ...sections] };
    expect(reportFigures(full).map(({ title, group }) => [title, group])).toEqual(
      expect.arrayContaining([
        ["Level 1 DFD", "Diagrams"],
        ["Home screen", "Appendix screenshots"],
      ]),
    );
    const titles = (figures?: Set<string>) =>
      slidesFromReport(full, { figures })
        .slides.filter((slide) => slide.figureId)
        .map((slide) => slide.title);
    expect(titles()).toContain("Home screen");
    expect(titles(new Set([diagram.id]))).toEqual(["Level 1 DFD"]);
    expect(titles(new Set())).toEqual([]);
  });

  test("an empty report still gives a deck to fill in, titled for the student to change", () => {
    const doc = report();
    const deck = slidesFromReport({ ...doc, details: { ...doc.details, title: "" } });
    expect(deck.slides[0].title).toBe("Your project's title");
    expect(deck.slides.find((slide) => slide.title === "Objectives")?.points).toEqual([]);
    expect(deck.slides.at(-1)?.points).toEqual(["Questions?"]);
  });
});

describe("editing slides", () => {
  const slides = slidesFromReport(report()).slides.slice(0, 3);
  const ids = slides.map((slide) => slide.id);

  test("moves a slide up or down, not past either end", () => {
    expect(slideEdits.move(slides, ids[2], -1).map((slide) => slide.id)).toEqual([ids[0], ids[2], ids[1]]);
    expect(slideEdits.move(slides, ids[0], -1)).toBe(slides);
    expect(slideEdits.move(slides, ids[2], 1)).toBe(slides);
  });

  test("duplicates a slide just after it, with its own id", () => {
    const next = slideEdits.duplicate(slides, ids[0], "copy");
    expect(next.map((slide) => slide.id)).toEqual([ids[0], "copy", ids[1], ids[2]]);
    expect({ ...next[1], id: ids[0] }).toEqual(slides[0]);
    expect(slideEdits.duplicate(slides, ids[0])[1].id).not.toBe(ids[0]);
    // A deep copy: editing the copy's points leaves the first alone.
    next[1].points.push("Only on the copy");
    expect(slides[0].points).not.toContain("Only on the copy");
    expect(slideEdits.duplicate(slides, "gone")).toBe(slides);
  });

  test("moves a dragged slide before another, or to the end", () => {
    const order = (moved: typeof slides) => moved.map((slide) => slide.id);
    expect(order(slideEdits.moveTo(slides, ids[2], ids[0]))).toEqual([ids[2], ids[0], ids[1]]);
    expect(order(slideEdits.moveTo(slides, ids[0], ids[2]))).toEqual([ids[1], ids[0], ids[2]]);
    expect(order(slideEdits.moveTo(slides, ids[0], null))).toEqual([ids[1], ids[2], ids[0]]);
    // Dropped where it already is, on itself, or with an id that isn't there: the same slides back.
    expect(slideEdits.moveTo(slides, ids[0], ids[1])).toBe(slides);
    expect(slideEdits.moveTo(slides, ids[1], ids[1])).toBe(slides);
    expect(slideEdits.moveTo(slides, ids[2], null)).toBe(slides);
    expect(slideEdits.moveTo(slides, "gone", ids[0])).toBe(slides);
    expect(slideEdits.moveTo(slides, ids[0], "gone")).toBe(slides);
  });

  test("adds a slide after one, removes one and edits one", () => {
    const added = slideEdits.add(slides, ids[0]);
    expect(added).toHaveLength(4);
    expect(added[1]).toMatchObject({ layout: "points", title: "", points: [] });
    expect(slideEdits.remove(added, added[1].id).map((slide) => slide.id)).toEqual(ids);
    expect(slideEdits.patch(slides, ids[1], { title: "Why" })[1].title).toBe("Why");
  });
});

describe("the deck's theme", () => {
  test("the colours follow the paper, and the highlight is the theme's", () => {
    expect(deckColors()).toMatchObject({ paper: "F5F5F0", ink: "27272A", mark: "F1F47E" });
    expect(deckColors({ mark: "BFDBFE", paper: "dark" })).toMatchObject({
      paper: "18181B",
      ink: "F4F4F5",
      mark: "BFDBFE",
    });
  });

  test("text on the highlight is dark on a pale colour and white on a dark one", () => {
    expect(deckColors().markInk).toBe("27272A");
    expect(deckColors({ mark: "1E3A8A", paper: "light" }).markInk).toBe("FFFFFF");
    expect(contrastRatio("FFFFFF", "000000")).toBeCloseTo(21, 0);
  });

  test("bullets use the highlight only where it shows against the paper", () => {
    expect(deckColors({ mark: "F1F47E", paper: "light" }).bullet).toBe("27272A");
    expect(deckColors({ mark: "F1F47E", paper: "dark" }).bullet).toBe("F1F47E");
  });

  test("a deck saved before themes and notes still loads; a bad highlight doesn't", () => {
    const old = {
      version: 1,
      slides: [{ id: "a", layout: "points", title: "Hi", points: ["x"] }],
      builtFrom: "x",
      updatedAt: "y",
    };
    expect(deckSchema.safeParse(old).success).toBe(true);
    expect(deckSchema.safeParse({ ...old, theme: { mark: "BFDBFE", paper: "dark" } }).success).toBe(true);
    for (const mark of ["fff", "#F1F47E", "f1f47e"]) {
      expect(deckSchema.safeParse({ ...old, theme: { mark, paper: "light" } }).success).toBe(false);
    }
  });

  test("notes can be patched onto a slide", () => {
    const slides = [{ id: "a", layout: "points" as const, title: "", points: [] }];
    expect(slideEdits.patch(slides, "a", { notes: "Say hello" })[0].notes).toBe("Say hello");
  });
});

describe("presentations of the student's own (the Slides tool)", () => {
  test("a new one is a title slide with room for who presents, a points slide and a closing one, and saves", () => {
    const presentation = newPresentation();
    expect(presentation.slides.map((slide) => slide.layout)).toEqual(["title", "points", "end"]);
    expect(presentation.slides[0]).toMatchObject({ kicker: "", by: [], to: [] });
    expect(presentation.slides[2].title).toBe("Thank you");
    expect(presentationSchema.safeParse(presentation).success).toBe(true);
  });

  test("each new layout starts with its own fields, and a slide switched to two columns gets empty ones", () => {
    expect(newSlide("columns").columns).toEqual([
      { title: "", points: [] },
      { title: "", points: [] },
    ]);
    expect(newSlide("stat").value).toBe("");
    const switched = { ...newSlide("points"), layout: "columns" as const };
    expect(columnsOf(switched)).toEqual([
      { title: "", points: [] },
      { title: "", points: [] },
    ]);
  });

  test("a deck with the new layouts and fields still reads as a defense deck too", () => {
    const deck = {
      version: 1,
      builtFrom: "x",
      updatedAt: "y",
      slides: [
        { ...newSlide("title"), by: ["Sita Sharma (Roll no. 12)"], to: ["Ram Thapa"] },
        {
          ...newSlide("columns"),
          columns: [
            { title: "Before", points: ["a"] },
            { title: "After", points: ["b"] },
          ],
        },
        { ...newSlide("stat"), value: "68%" },
        newSlide("quote"),
        newSlide("section"),
      ],
    };
    expect(deckSchema.safeParse(deck).success).toBe(true);
    expect(deckSchema.safeParse({ ...deck, slides: [{ ...newSlide("stat"), value: "x".repeat(41) }] }).success).toBe(
      false,
    );
  });

  test("a patch is clamped to what a saved deck allows, so a long paste can't stop it loading", () => {
    const slides = [newSlide("title"), newSlide("columns")];
    const long = "x".repeat(5000);
    const many = Array.from({ length: 60 }, () => long);
    const [title, columns] = slideEdits.patch(
      slideEdits.patch(slides, slides[0].id, { title: long, kicker: long, by: many, to: many, points: many }),
      slides[1].id,
      {
        value: long,
        columns: [
          { title: long, points: many },
          { title: "", points: [] },
          { title: "", points: [] },
        ],
      },
    );
    expect(title.title).toHaveLength(slideLimits.title);
    expect(title.kicker).toHaveLength(slideLimits.kicker);
    expect(title.by).toHaveLength(slideLimits.people);
    expect(title.by?.[0]).toHaveLength(slideLimits.person);
    expect(title.points).toHaveLength(slideLimits.points);
    expect(columns.columns).toHaveLength(2);
    expect(columns.columns?.[0].points[0]).toHaveLength(slideLimits.point);
    expect(columns.value).toHaveLength(slideLimits.value);
    expect(presentationSchema.safeParse({ version: 1, slides: [title, columns], updatedAt: "y" }).success).toBe(true);
  });

  test("the title slide's line above falls back to the deck's, and the Presented by / to row shows when filled", () => {
    const slide = newSlide("title");
    expect(kickerOf(slide, "Project defense")).toBe("Project defense");
    expect(kickerOf({ ...slide, kicker: " Physics, Grade 12 " }, "Project defense")).toBe("Physics, Grade 12");
    expect(hasPeople(slide)).toBe(false);
    expect(hasPeople({ ...slide, to: ["Ram Thapa"] })).toBe(true);
  });

  test("the name and the file come from the title slide", () => {
    const slides = [{ ...newSlide("title"), title: " Solar Power in Nepal " }, newSlide("points")];
    expect(presentationName(slides)).toBe("Solar Power in Nepal");
    expect(slidesFileName(presentationName(slides), "pptx", "presentation")).toBe("solar-power-in-nepal-slides.pptx");
    expect(slidesFileName("", "pptx", "presentation")).toBe("presentation-slides.pptx");
  });

  test("a short big number is drawn bigger than a long one", () => {
    expect(statSize("68%")).toBeGreaterThan(statSize("Rs 1.2 lakh"));
  });

  test("a title for the PowerPoint file breaks into lines that fit, and steps down in size when they don't", () => {
    // Every letter (and space) is 0.5em wide: at 72pt, half an inch.
    const measure = (line: string, size: number) => (line.length * size * 0.5) / 72;
    const box = { w: 5, h: 3, size: 72, min: 24, lineHeight: 1 };
    expect(fitTitleLines("Solar power", box, measure)).toEqual({ size: 72, lines: ["Solar", "power"] });
    // Four lines at 72pt would be 4in, so it steps down until three fit.
    expect(fitTitleLines("Solar micro grids in Nepal", box, measure).lines).toHaveLength(3);
    const long = fitTitleLines("Solar micro-grids for rural homes in the hills of Nepal", box, measure);
    expect(long.size).toBeLessThan(72);
    expect((long.lines.length * long.size) / 72).toBeLessThanOrEqual(3);
    expect(long.lines.join(" ")).toBe("Solar micro-grids for rural homes in the hills of Nepal");
    // A word wider than the box keeps its own line, and the size never goes under the minimum.
    expect(fitTitleLines("Antidisestablishmentarianism", { ...box, w: 1, h: 0.1 }, measure)).toEqual({
      size: 24,
      lines: ["Antidisestablishmentarianism"],
    });
    expect(fitTitleLines("   ", box, measure).lines).toEqual([]);
  });
});

describe("Campus's strip", () => {
  test("is dark on either paper, its labels readable on it", () => {
    for (const paper of ["light", "dark"] as const) {
      const colors = deckColors({ ...defaultTheme, style: "campus", paper });
      // Dark enough that white would read on it: never the near-white ink of dark paper.
      expect(contrastRatio(colors.strip, "FFFFFF")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.strip, colors.stripInk)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("a searched picture's credit", () => {
  test("whatever the search sent, the slide still reads back as a slide", () => {
    const slide = newSlide("picture");
    const [patched] = slideEdits.patch([slide], slide.id, {
      image: { id: "pic-1", alt: "x".repeat(900), credit: "c".repeat(900), source: "https://a b" },
    });
    expect(patched.image?.alt).toHaveLength(slideLimits.alt);
    expect(patched.image?.credit).toHaveLength(slideLimits.credit);
    expect(patched.image?.source).toBeUndefined();
    const deck = { ...newPresentation([patched]) };
    expect(presentationSchema.safeParse(deck).success).toBe(true);
    const [linked] = slideEdits.patch([slide], slide.id, {
      image: { id: "pic-1", alt: "", source: "javascript:alert(1)" },
    });
    expect(linked.image?.source).toBeUndefined();
  });
});

describe("the deck's style", () => {
  test("a deck saved before styles gets Paper, and a style that isn't one doesn't load", () => {
    expect(lookOf(undefined).name).toBe("Paper");
    expect(lookOf({ mark: "F1F47E", paper: "light" }).name).toBe("Paper");
    const deck = { version: 1, slides: [], updatedAt: "y" };
    expect(
      presentationSchema.safeParse({ ...deck, theme: { mark: "F1F47E", paper: "dark", style: "bold" } }).success,
    ).toBe(true);
    expect(
      presentationSchema.safeParse({ ...deck, theme: { mark: "F1F47E", paper: "dark", style: "fancy" } }).success,
    ).toBe(false);
  });

  test("Bold fills its title, section and closing slides with the accent, in the accent's ink, with no highlight", () => {
    const theme = { mark: "1E3A8A", paper: "light" as const, style: "bold" as const };
    const cover = slideColors(theme, "title");
    expect(cover.paper).toBe("1E3A8A");
    expect(cover.ink).toBe("FFFFFF");
    expect(cover.highlight).toBe(false);
    for (const layout of ["section", "end"] as const) expect(slideColors(theme, layout).paper).toBe("1E3A8A");
    const content = slideColors(theme, "points");
    expect(content.paper).toBe(deckColors(theme).paper);
    expect(content.highlight).toBe(true);
  });

  test("Editorial and Grid show the title plain; Paper keeps its highlight", () => {
    const base = { mark: "F1F47E", paper: "light" as const };
    expect(slideColors({ ...base, style: "editorial" }, "title").highlight).toBe(false);
    expect(slideColors({ ...base, style: "grid" }, "stat").highlight).toBe(false);
    expect(slideColors({ ...base, style: "paper" }, "title").highlight).toBe(true);
  });
});

describe("the newer styles", () => {
  test("every style has a look", () => {
    for (const style of slideStyles) expect(styleLooks[style].name.length).toBeGreaterThan(0);
    expect(slideStyles.slice(4)).toEqual(["campus", "minimal", "chalk", "split"]);
  });

  test("Chalk's own paper colours replace the base ones on dark and light paper, the others keep them", () => {
    const base = { mark: "F1F47E" };
    expect(deckColors({ ...base, paper: "dark", style: "chalk" })).toMatchObject({ paper: "1E2B26", ink: "F1F0E8" });
    expect(deckColors({ ...base, paper: "light", style: "chalk" })).toMatchObject({ paper: "FBFBF8", ink: "1F2933" });
    expect(deckColors({ ...base, paper: "dark", style: "grid" }).paper).toBe("18181B");
    expect(slideColors({ ...base, paper: "dark", style: "chalk" }, "points").paper).toBe("1E2B26");
  });

  test("the bullet and the ink on the highlight are chosen against Chalk's paper", () => {
    const slate = { paper: "dark" as const, style: "chalk" as const };
    const dark = deckColors({ ...slate, mark: "F1F47E" });
    expect(dark.bullet).toBe("F1F47E");
    expect(contrastRatio(dark.markInk, dark.mark)).toBeGreaterThan(4.5);
    // A mark too close to the slate falls back to the ink.
    expect(deckColors({ ...slate, mark: "24342E" }).bullet).toBe("F1F0E8");
    expect(deckColors({ mark: "FBFBF8", paper: "light", style: "chalk" }).bullet).toBe("1F2933");
  });

  test("only Split's title, section and closing slides have its block, reaching below their title", () => {
    for (const style of slideStyles) {
      for (const layout of slideLayouts) {
        const expected = style === "split" && (layout === "title" || layout === "section" || layout === "end");
        expect(splitCover(styleLooks[style], layout)).toBe(expected);
      }
    }
    expect(splitBlockHeight("title")).toBeCloseTo(4.15);
    expect(splitBlockHeight("section")).toBeCloseTo(4.3);
    expect(splitBlockHeight("end")).toBeCloseTo(3.9);
  });

  test("none of the new styles shows a highlight, and Split's slides keep the normal colours", () => {
    for (const style of ["campus", "minimal", "chalk", "split"] as const) {
      expect(slideColors({ mark: "F1F47E", paper: "light", style }, "title").highlight).toBe(false);
    }
    const split = { mark: "1E3A8A", paper: "light" as const, style: "split" as const };
    expect(slideColors(split, "title").paper).toBe(deckColors(split).paper);
  });
});

describe("picture slides", () => {
  test("a new picture slide has an empty picture; a slide switched to the layout gets one on reading", () => {
    expect(newSlide("picture").image).toEqual({ alt: "" });
    expect(newSlide("photo").image).toEqual({ alt: "" });
    expect(imageOf(newSlide("points"))).toEqual({ alt: "" });
  });

  test("a presentation with pictures reads back, and a too-long description doesn't", () => {
    const slides = [{ ...newSlide("picture"), image: { id: "img-1", alt: "a photo of the water filter" } }];
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
    const long = [{ ...newSlide("photo"), image: { alt: "x".repeat(slideLimits.alt + 1) } }];
    expect(presentationSchema.safeParse({ version: 1, slides: long, updatedAt: "x" }).success).toBe(false);
    const unsafe = [{ ...newSlide("photo"), image: { id: "../x", alt: "" } }];
    expect(presentationSchema.safeParse({ version: 1, slides: unsafe, updatedAt: "x" }).success).toBe(false);
  });

  test("a patch clamps the description", () => {
    const [slide] = slideEdits.patch([newSlide("picture")], "none", {});
    const patched = slideEdits.patch([slide], slide.id, { image: { alt: "y".repeat(500) } });
    expect(patched[0].image?.alt.length).toBe(slideLimits.alt);
  });

  test("the images a presentation uses are listed once each, and none for slides without one", () => {
    const slides = [
      { ...newSlide("picture"), image: { id: "a", alt: "" } },
      { ...newSlide("photo"), image: { id: "b", alt: "x" } },
      { ...newSlide("picture"), image: { id: "a", alt: "again" } },
      newSlide("photo"),
      newSlide("points"),
    ];
    expect(presentationImageIds({ slides })).toEqual(["a", "b"]);
    expect(presentationImageIds({ slides: [] })).toEqual([]);
  });

  test("the line between the points and the picture snaps to steps, within its ends", () => {
    expect(snapPointsShare(0.41)).toBe(0.4);
    expect(snapPointsShare(0.43)).toBe(0.45);
    expect(snapPointsShare(0.1)).toBe(pictureSplit.min);
    expect(snapPointsShare(0.9)).toBe(pictureSplit.max);
    expect(snapPointsShare(Number.NaN)).toBe(slideDesign.picture.points);
    // Unset is the design's split; an odd saved value is pulled back in, not refused.
    expect(pointsShareOf({})).toBe(slideDesign.picture.points);
    expect(pointsShareOf({ pointsShare: 2 })).toBe(pictureSplit.max);
    const slides = [{ ...newSlide("picture"), pointsShare: 7 }];
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
  });

  test("a patch snaps the split, and the boxes follow it, the gap kept", () => {
    const slide = newSlide("picture");
    expect(slideEdits.patch([slide], slide.id, { pointsShare: 0.33 })[0].pointsShare).toBe(0.35);
    expect(pictureBoxesFor()).toEqual(pictureBoxes);
    const wide = pictureBoxesFor(pictureSplit.min);
    expect(wide.image.w).toBeGreaterThan(pictureBoxes.image.w);
    expect(wide.points.w + slideDesign.picture.gap + wide.image.w).toBeCloseTo(slideDesign.textWidth);
  });

  test("points beside a bigger picture step down sooner, never up past the column's size", () => {
    const points = Array.from({ length: 5 }, () => "A point of about forty characters, more or less");
    expect(picturePointsSize({ points })).toBe(16);
    expect(picturePointsSize({ points, pointsShare: pictureSplit.min })).toBe(14);
    expect(picturePointsSize({ points: ["Short"], pointsShare: pictureSplit.max })).toBe(18);
  });
});

describe("gallerySlides", () => {
  const make = (...layouts: SlideLayout[]) => layouts.map((layout) => newSlide(layout));
  const layoutsOf = (slides: Slide[]) => slides.map((slide) => slide.layout);

  test("is the title, the first content slide and the first section or closing slide", () => {
    expect(layoutsOf(gallerySlides(make("title", "points", "stat", "end")))).toEqual(["title", "points", "end"]);
    // The section comes before the content slide in the deck, and the three keep the deck's order.
    expect(layoutsOf(gallerySlides(make("title", "section", "points", "end")))).toEqual(["title", "section", "points"]);
  });

  test("takes the next slides in order when the deck lacks a content or a closing slide", () => {
    const noContent = make("title", "section", "end", "section");
    expect(gallerySlides(noContent)).toEqual(noContent.slice(0, 3));
    const noClosing = make("title", "points", "columns", "stat");
    expect(gallerySlides(noClosing)).toEqual(noClosing.slice(0, 3));
  });

  test("gives fewer than three for a short deck, and none for an empty one", () => {
    const two = make("title", "end");
    expect(gallerySlides(two)).toEqual(two);
    const one = make("points");
    expect(gallerySlides(one)).toEqual(one);
    expect(gallerySlides([])).toEqual([]);
  });
});

describe("table slides", () => {
  test("the first line is the header, cells are trimmed and short rows padded", () => {
    const table = tableOf(["Item | Solar |  Diesel ", "Cost per month|Rs 900", "Noise"]);
    expect(table.head).toEqual(["Item", "Solar", "Diesel"]);
    expect(table.rows).toEqual([
      ["Cost per month", "Rs 900", ""],
      ["Noise", "", ""],
    ]);
    expect(table.columns).toBe(3);
  });

  test("blank lines, empty rows, markdown's outer bars and its divider row are not cells or rows", () => {
    const table = tableOf(["", "| A | B |", "|---|:--:|", "   ", "| 1 | 2 |", "|  |  |"]);
    expect(table).toEqual({ head: ["A", "B"], rows: [["1", "2"]], columns: 2 });
  });

  test("a line without a bar is a one-cell row, and no lines is no table", () => {
    expect(tableOf(["Only one"])).toEqual({ head: ["Only one"], rows: [], columns: 1 });
    expect(tableOf([])).toEqual({ head: [], rows: [], columns: 0 });
  });

  test("keeps at most 10 rows and 6 columns, and says when it cut", () => {
    const wide = Array.from({ length: 12 }, (_, row) =>
      Array.from({ length: 8 }, (_, cell) => `${row}.${cell}`).join("|"),
    );
    const table = tableOf(wide);
    expect(table.columns).toBe(tableLimits.columns);
    expect(table.rows).toHaveLength(tableLimits.rows - 1);
    expect(table.head).toHaveLength(6);
    expect(tableCut(wide)).toBe(true);
    expect(tableCut(wide.slice(0, 10).map((line) => line.split("|").slice(0, 6).join("|")))).toBe(false);
    expect(tableCut(["a|b"])).toBe(false);
  });

  test("a column of numbers is found, under any header, ignoring empty cells", () => {
    const rows = [
      ["Diesel", "Rs 3,000", "45%", "12.5", "3 kWh", "Week 1"],
      ["Solar", "Rs 900", "", "-4", "10 kWh", "Week 2"],
    ];
    const found = [0, 1, 2, 3, 4, 5].map((column) => numericColumn({ rows }, column));
    expect(found).toEqual([false, true, true, true, true, false]);
    expect(numericColumn({ rows: [] }, 0)).toBe(false);
    expect(numericColumn({ rows: [["", ""]] }, 0)).toBe(false);
    // The header never counts: "Rs" over numbers is still a column of numbers.
    const table = tableOf(["Cost (Rs)", "5", "6"]);
    expect(numericColumn(table, 0)).toBe(true);
  });

  test("rows get smaller as they grow in number and always fit the body", () => {
    let previous = { rowH: Infinity, size: Infinity };
    for (let rows = 1; rows <= tableLimits.rows; rows++) {
      const sizes = tableSizes(rows);
      expect(sizes.size).toBeLessThanOrEqual(previous.size);
      expect(sizes.rowH).toBeLessThanOrEqual(previous.rowH);
      expect(sizes.rowH * rows).toBeLessThanOrEqual(slideDesign.body.h + 1e-9);
      // A line of text fits its row.
      expect((sizes.size * 1.15) / 72).toBeLessThan(sizes.rowH);
      previous = sizes;
    }
    expect(tableSizes(4).size).toBe(18);
    expect(tableSizes(10).size).toBe(12);
  });
});

describe("timeline slides", () => {
  test("each line is when | what; a line without a bar is only a what", () => {
    expect(timelineOf(["Week 1 | Survey the villages", " | Build ", "Report", "Week 3 | A | B"])).toEqual([
      { when: "Week 1", what: "Survey the villages" },
      { when: "", what: "Build" },
      { when: "", what: "Report" },
      { when: "Week 3", what: "A | B" },
    ]);
    expect(timelineOf(["", "  ", "|"])).toEqual([]);
  });

  test("keeps at most 7 steps, and says when it cut", () => {
    const lines = Array.from({ length: 9 }, (_, at) => `Week ${at + 1} | Step`);
    expect(timelineOf(lines)).toHaveLength(timelineLimit);
    expect(timelineCut(lines)).toBe(true);
    expect(timelineCut(lines.slice(0, 7))).toBe(false);
  });

  test("text gets smaller as steps are added, and the 'when' is smaller than the 'what'", () => {
    let previous = Infinity;
    for (let steps = 1; steps <= timelineLimit; steps++) {
      const { what, when } = timelineSizes(steps);
      expect(what).toBeLessThanOrEqual(previous);
      expect(when).toBeLessThan(what);
      previous = what;
    }
    expect(timelineSizes(4).what).toBe(16);
    expect(timelineSizes(7).what).toBe(12);
  });

  test("the boxes sit inside the body, the dot on the line", () => {
    const { timeline, body } = slideDesign;
    expect(timeline.when.y).toBeGreaterThanOrEqual(body.y);
    expect(timeline.when.y + timeline.when.h).toBeLessThan(timeline.line.y - timeline.dot / 2);
    expect(timeline.what.y).toBeGreaterThan(timeline.line.y + timeline.dot / 2);
    expect(timeline.what.y + timeline.what.h).toBeLessThanOrEqual(body.y + body.h);
  });
});

describe("table and timeline layouts", () => {
  test("they are offered, named, titled, start empty and save", () => {
    for (const layout of ["table", "timeline"] as const) {
      expect(textLayouts).toContain(layout);
      expect(hasTitleBox(layout)).toBe(true);
      expect(newSlide(layout)).toMatchObject({ layout, title: "", points: [] });
    }
    const slides = [
      { ...newSlide("table"), points: ["A | B", "1 | 2"] },
      { ...newSlide("timeline"), points: ["Week 1 | Survey"] },
    ];
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
  });
});

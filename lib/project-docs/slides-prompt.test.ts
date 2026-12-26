import { describe, expect, test } from "bun:test";

import { newSlide, presentationSchema } from "./slides";
import {
  deckStructure,
  parseSlidesReply,
  slidesFromReply,
  slidesPrompt,
  structureOf,
  structureSlides,
  structures,
} from "./slides-prompt";

const reply = `Sure! Here are your slides:

\`\`\`
@@ title
# Solar Power in Rural Nepal
- How micro-grids reach villages
> Introduce the topic.
@@ points
# Why it matters
- **Many villages** are far from the grid.
* Diesel is costly to carry
• Kerosene lamps are unsafe
> Talk about Jumla.
> Mention the cost.
@@ two columns
# Grid and micro-grid
## National grid
- Cheap where it reaches
## Micro-grid
- Built in a few months
- Run by the village
@@ stat
# Homes without power
= [check: a real figure]
- in the districts we looked at
@@ quote
# "Light changed how our children study."
- A teacher in Humla, 2019
@@ section
# What we found
@@ fancy-layout
# Next steps
- Visit two sites
@@ end
# Thank you
- Questions?
\`\`\`
Let me know if you want changes!`;

describe("reading the AI's reply", () => {
  const slides = parseSlidesReply(reply);

  test("every slide, in order, each in its layout; an unknown layout is a points slide", () => {
    expect(slides.map((slide) => slide.layout)).toEqual([
      "title",
      "points",
      "columns",
      "stat",
      "quote",
      "section",
      "points",
      "end",
    ]);
    expect(slides.map((slide) => slide.title)).toEqual([
      "Solar Power in Rural Nepal",
      "Why it matters",
      "Grid and micro-grid",
      "Homes without power",
      "Light changed how our children study.",
      "What we found",
      "Next steps",
      "Thank you",
    ]);
  });

  test("points lose their bullets, bold and full stop; notes join; the words around the code block go", () => {
    expect(slides[1].points).toEqual([
      "Many villages are far from the grid",
      "Diesel is costly to carry",
      "Kerosene lamps are unsafe",
    ]);
    expect(slides[1].notes).toBe("Talk about Jumla. Mention the cost.");
    expect(slides[0].points).toEqual(["How micro-grids reach villages"]);
  });

  test("two columns get their headings and points, a big number its value, a quote who said it", () => {
    expect(slides[2].columns).toEqual([
      { title: "National grid", points: ["Cheap where it reaches"] },
      { title: "Micro-grid", points: ["Built in a few months", "Run by the village"] },
    ]);
    expect(slides[3].value).toBe("[check: a real figure]");
    expect(slides[3].points).toEqual(["in the districts we looked at"]);
    expect(slides[4].points).toEqual(["A teacher in Humla, 2019"]);
  });

  test("the slides read as a saved presentation", () => {
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
  });

  test("a reply cut off halfway still gives the slides that came; one with no slides gives none", () => {
    const cut = parseSlidesReply("```\n@@ title\n# A\n@@ points\n# B\n- one\n@@ po");
    expect(cut.map((slide) => slide.title)).toEqual(["A", "B"]);
    expect(parseSlidesReply("I can't help with that.")).toEqual([]);
  });

  test("long lines are cut to what a saved deck allows", () => {
    const [slide] = parseSlidesReply(`@@ points\n# ${"t".repeat(400)}\n- ${"p".repeat(1200)}`);
    expect(slide.title).toHaveLength(300);
    expect(slide.points[0]).toHaveLength(1000);
  });

  test("the title slide keeps the student's own line above, Presented by and Presented to", () => {
    const current = [
      {
        id: "a",
        layout: "title" as const,
        title: "Old",
        points: [],
        kicker: "Physics",
        by: ["Sita (12)"],
        to: ["Ram"],
      },
    ];
    const [cover] = slidesFromReply(reply, current, "Energy, BSc 2nd year");
    expect(cover).toMatchObject({
      title: "Solar Power in Rural Nepal",
      kicker: "Physics",
      by: ["Sita (12)"],
      to: ["Ram"],
    });
    const [fresh] = slidesFromReply(reply, [], "Energy, BSc 2nd year");
    expect(fresh).toMatchObject({ kicker: "Energy, BSc 2nd year", by: [], to: [] });
  });
});

describe("the prompt", () => {
  const options = { topic: "", course: "", slides: 10, density: "standard" as const, structure: structures[0] };

  test("asks for the slide count and the outline, the format, and no personal details", () => {
    const prompt = slidesPrompt({ ...options, topic: "Solar power in rural Nepal", course: "Energy, BSc" });
    expect(prompt).toContain("Topic: Solar power in rural Nepal");
    expect(prompt).toContain("Course or occasion: Energy, BSc");
    expect(prompt).toContain("Slides: exactly 10");
    expect(prompt).toContain('points "What it is": A plain definition');
    expect(prompt).toContain("@@ columns");
    expect(prompt).toContain("No names, roll numbers or teachers");
    expect(prompt).not.toContain("Wait for it");
  });

  test("without a topic it waits for the student to give one; the count stays within bounds", () => {
    const prompt = slidesPrompt({ ...options, slides: 99 });
    expect(prompt).toContain("Wait for it");
    expect(prompt).toContain(`Slides: exactly 30`);
  });

  test("the density sets how much a slide says", () => {
    expect(slidesPrompt({ ...options, density: "minimal" })).toContain("At most 3 points a slide");
    expect(slidesPrompt({ ...options, density: "detailed" })).toContain("At most 6 points a slide");
  });

  test("its own example reads back as slides", () => {
    const example = slidesPrompt(options).match(/```\n([\s\S]*?)```/)?.[1] ?? "";
    expect(parseSlidesReply(example).map((slide) => slide.layout)).toEqual(["title", "stat", "columns", "end"]);
  });
});

describe("picture slides in the AI's reply", () => {
  const slides = parseSlidesReply(`@@ picture
# The control box
- Holds the charge controller
- Sits by the battery
! a photo of a village micro-grid control box
@@ photo
# Our village site
! the solar panels on a hillside
@@ points
# Not a picture
! ignored here
@@ full picture
# Spelled out
@@ picture
! only a description`);

  test("'!' gives the picture's description, on picture slides only", () => {
    expect(slides.map((slide) => slide.layout)).toEqual(["picture", "photo", "points", "photo", "picture"]);
    expect(slides[0].image).toEqual({ alt: "a photo of a village micro-grid control box" });
    expect(slides[0].points).toEqual(["Holds the charge controller", "Sits by the battery"]);
    expect(slides[1].image).toEqual({ alt: "the solar panels on a hillside" });
    expect(slides[2].image).toBeUndefined();
  });

  test("a picture slide with only a description is kept; one without a picture or the text isn't", () => {
    expect(slides[4].image?.alt).toBe("only a description");
    expect(parseSlidesReply("@@ picture\n")).toEqual([]);
  });

  test("the prompt teaches the layouts and the '!' line, and the result saves", () => {
    const prompt = slidesPrompt({
      topic: "x",
      course: "",
      slides: 8,
      density: "standard",
      structure: structureOf("seminar"),
    });
    expect(prompt).toContain("@@ picture");
    expect(prompt).toContain("@@ photo");
    expect(prompt).toContain('"! "');
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
  });
});

describe("table and timeline slides in the AI's reply", () => {
  const slides = parseSlidesReply(`@@ table
# Solar or diesel
- Option | Cost a month | Built in
- Solar | Rs 900 | 3 months
- Diesel | Rs 3,000 | 1 month
> Compare the two.
@@ timeline
# Our plan
- Week 1 | Survey the villages
- Week 2-3 | Build the prototype
- Test the batteries
@@ schedule
# Aliased
- Day 1 | Start`);

  test("the lines under a table or timeline slide are its rows or steps, bars kept", () => {
    expect(slides.map((slide) => slide.layout)).toEqual(["table", "timeline", "timeline"]);
    expect(slides[0].points).toEqual([
      "Option | Cost a month | Built in",
      "Solar | Rs 900 | 3 months",
      "Diesel | Rs 3,000 | 1 month",
    ]);
    expect(slides[0].notes).toBe("Compare the two.");
    expect(slides[1].points).toHaveLength(3);
  });

  test("the prompt teaches both layouts, and the result saves", () => {
    const prompt = slidesPrompt({
      topic: "x",
      course: "",
      slides: 8,
      density: "standard",
      structure: structureOf("seminar"),
    });
    expect(prompt).toContain("@@ table");
    expect(prompt).toContain("@@ timeline");
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
  });
});

describe("starting structures", () => {
  test("each starts with a title slide and ends with a closing one, and its slides save", () => {
    for (const structure of [...structures, structureOf("blank")]) {
      const slides = structureSlides(structure);
      expect(slides[0].layout).toBe("title");
      expect(slides.at(-1)?.layout).toBe("end");
      expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: "x" }).success).toBe(true);
    }
  });
});

describe("the open deck as the prompt's outline", () => {
  test("a deck with nothing written has none", () => {
    expect(deckStructure([newSlide("title"), { ...newSlide("points"), title: " " }])).toBeNull();
  });

  test("each slide's layout, title and the start of what it says, in order, without the title slide's names", () => {
    const deck = deckStructure([
      { ...newSlide("title"), title: "Agile in Nepal", by: ["Sita Sharma"], to: ["Ram Thapa"] },
      { ...newSlide("points"), title: 'The "daily" stand-up', points: ["Fifteen minutes", "", "Same time", "b", "c"] },
      { ...newSlide("points"), title: "" },
      { ...newSlide("end"), title: "Thank you" },
    ])!;
    expect(deck.key).toBe("deck");
    expect(deck.slides.map((stub) => stub.layout)).toEqual(["title", "points", "points", "end"]);
    expect(deck.slides[1]).toEqual({
      layout: "points",
      title: "The 'daily' stand-up",
      about: "Keep this slide's subject. It says now: Fifteen minutes; Same time; b.",
    });
    expect(deck.slides[2].about).toBe("A slide that fits here.");
    const prompt = slidesPrompt({ topic: "Agile", course: "", slides: 4, density: "standard", structure: deck });
    expect(prompt).toContain('1. title "Agile in Nepal": The presentation\'s title.');
    expect(prompt).toContain("3. points: A slide that fits here.");
    expect(prompt).not.toContain("Sita");
    expect(prompt).not.toContain("Ram Thapa");
  });
});

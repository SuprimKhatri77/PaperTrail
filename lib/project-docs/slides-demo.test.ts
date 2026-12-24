import { describe, expect, test } from "bun:test";

import { demoStream } from "./agent-demo";
import { newSlide, presentationSchema, type Slide } from "./slides";
import {
  emptySlide,
  isDemoDeck,
  type Landed,
  landSlide,
  readBlock,
  type SlidesDemoMode,
  slidesDemoCommands,
  slidesDemoTurn,
  slidesReplyReader,
  undoReply,
} from "./slides-demo";
import { bannedWords } from "./slides-prompt";

/** Streams a turn's reply through the reader into `deck`, as the chat does; returns the deck and what landed. */
function run(mode: SlidesDemoMode, reply: string, deck: Slide[]) {
  const before = deck;
  let slides = deck;
  const landed: Landed[] = [];
  const reader = slidesReplyReader();
  const take = (blocks: string[]) => {
    for (const block of blocks) {
      const slide = readBlock(mode, block, before);
      const result = slide && landSlide(mode, slides, slide, landed.length === 0);
      if (!result) continue;
      slides = result.slides;
      landed.push(result.landed);
    }
  };
  for (const piece of demoStream(reply, () => 0.5)) take(reader.push(piece.text));
  take(reader.end());
  return { slides, landed, before };
}

function blankDeck(): Slide[] {
  const title = {
    ...newSlide("title"),
    title: "My talk",
    by: ["Sita Sharma"],
    to: ["Ram Thapa"],
    kicker: "BCA 4th sem",
  };
  return [title, newSlide("points"), newSlide("end")];
}

const seminar = () => slidesDemoTurn([], "Make a seminar on solar micro-grids in rural Nepal");

describe("the slides agent demo", () => {
  test("every command gets an answer of its own", () => {
    const { slides } = run("replace", seminar().reply, blankDeck());
    for (const command of slidesDemoCommands) {
      const turn = slidesDemoTurn(slides, command);
      expect(turn.say).not.toContain("I can't do that one");
    }
  });

  test("the seminar streams in slide by slide, keeps who presents, and is a valid deck", () => {
    const turn = seminar();
    expect(turn.mode).toBe("replace");
    const { slides, landed } = run(turn.mode, turn.reply, blankDeck());
    expect(slides.map((slide) => slide.layout)).toEqual([
      "title",
      "points",
      "points",
      "points",
      "section",
      "points",
      "points",
      "columns",
      "points",
      "points",
      "end",
    ]);
    expect(landed).toHaveLength(11);
    expect(slides[0]).toMatchObject({
      title: "Solar Micro-grids in Rural Nepal",
      by: ["Sita Sharma"],
      to: ["Ram Thapa"],
      kicker: "BCA 4th sem",
    });
    expect(slides[7].columns?.map((column) => column.title)).toEqual(["What works", "What doesn't, yet"]);
    expect(presentationSchema.safeParse({ version: 1, slides, updatedAt: new Date().toISOString() }).success).toBe(
      true,
    );
    expect(isDemoDeck(slides)).toBe(true);
  });

  test("its words keep the prompt's own rules", () => {
    const text = [seminar(), ...slidesDemoCommands.map((command) => slidesDemoTurn([], command))]
      .map((turn) => `${turn.say}\n${turn.reply}`)
      .join("\n")
      .toLowerCase();
    expect(text).not.toMatch(/[—–]|!{2}|\p{Extended_Pictographic}/u);
    for (const word of bannedWords) expect(text).not.toContain(word);
    const titles = seminar()
      .reply.split("\n")
      .filter((line) => line.startsWith("# "));
    for (const title of titles) {
      expect(title).not.toContain(":");
      expect(title.split(/\s+/).length - 1).toBeLessThanOrEqual(8);
    }
  });

  test("a slide is landed only once its block is finished", () => {
    const reader = slidesReplyReader();
    expect(reader.push("@@ title\n# Solar")).toEqual([]);
    expect(reader.writing()).toEqual({ layout: "title", title: "Solar" });
    expect(reader.push(" power\n- One line\n\n@@ po")).toEqual(["@@ title\n# Solar power\n- One line\n"]);
    expect(reader.writing()).toEqual({ layout: "po", title: "" });
    expect(reader.push("ints\n# Why")).toEqual([]);
    expect(reader.end()).toEqual(["@@ points\n# Why"]);
    expect(reader.writing()).toBeNull();
  });

  test("shorter and notes only change the demo's own seminar", () => {
    const own = blankDeck();
    expect(slidesDemoTurn(own, "Make every slide shorter").reply).toBe("");
    expect(slidesDemoTurn(own, "Add speaker notes").reply).toBe("");
    expect(slidesDemoTurn(own, "Make every slide shorter").say).toContain("only change the solar micro-grids seminar");

    const { slides } = run("replace", seminar().reply, own);
    const short = slidesDemoTurn(slides, "Make every slide shorter");
    const after = run(short.mode, short.reply, slides).slides;
    expect(after).toHaveLength(slides.length);
    expect(Math.max(...after.map((slide) => slide.points.length))).toBeLessThanOrEqual(3);
  });

  test("notes go only on slides without any, and Undo takes back only what it wrote", () => {
    const { slides } = run("replace", seminar().reply, blankDeck());
    const mine = slides.map((slide, index) => (index === 2 ? { ...slide, notes: "My own notes" } : slide));
    const turn = slidesDemoTurn(mine, "Add speaker notes");
    expect(turn.mode).toBe("notes");
    const { slides: noted, landed, before } = run(turn.mode, turn.reply, mine);
    expect(noted[2].notes).toBe("My own notes");
    expect(noted[3].notes).toContain("real village");
    expect(landed).toHaveLength(slides.length - 1);
    // A note changed since stays as the student left it.
    const edited = noted.map((slide, index) => (index === 4 ? { ...slide, notes: "Changed" } : slide));
    const undone = undoReply(turn.mode, edited, before, landed);
    expect(undone[2].notes).toBe("My own notes");
    expect(undone[3].notes).toBe("");
    expect(undone[4].notes).toBe("Changed");
  });

  test("the big number goes before the closing slide, and Undo takes it out", () => {
    const deck = blankDeck();
    const turn = slidesDemoTurn(deck, "Add a slide with one big number");
    expect(turn.mode).toBe("insert");
    const { slides, landed, before } = run(turn.mode, turn.reply, deck);
    expect(slides.map((slide) => slide.layout)).toEqual(["title", "points", "stat", "end"]);
    expect(slides[2].value).toBe("[check: a real figure]");
    expect(undoReply(turn.mode, slides, before, landed)).toEqual(deck);
  });

  test("Undo after a replace brings the old deck back", () => {
    const deck = blankDeck();
    const { slides, landed, before } = run("replace", seminar().reply, deck);
    expect(undoReply("replace", slides, before, landed)).toBe(deck);
  });

  test("it lists the empty slides, and says what it can do otherwise", () => {
    const deck = blankDeck();
    expect(slidesDemoTurn(deck, "Which slides are still empty?").say).toBe(
      "1 of the 3 slides is still empty:\n- Slide 2: Untitled",
    );
    expect(emptySlide({ ...newSlide("stat"), value: "42%" })).toBe(false);
    expect(emptySlide(newSlide("picture"))).toBe(true);
    expect(emptySlide({ ...newSlide("photo"), image: { id: "a", alt: "" } })).toBe(false);
    expect(emptySlide({ ...newSlide("photo"), title: "Our site" })).toBe(false);
    expect(emptySlide(newSlide("table"))).toBe(true);
    expect(emptySlide(newSlide("timeline"))).toBe(true);
    expect(emptySlide({ ...newSlide("table"), points: ["A | B"] })).toBe(false);
    expect(slidesDemoTurn(deck, "Make a presentation").say).toContain("What's the topic");
    expect(slidesDemoTurn(deck, "Translate it into Nepali").say).toContain("I can't do that one yet");
  });
});

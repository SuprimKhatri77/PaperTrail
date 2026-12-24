import type { Slide } from "./slides";
import { parseSlidesReply, slidesFromReply } from "./slides-prompt";

/*
 * The Slides tool's agent, as a demo, before there is an AI provider: it knows
 * a fixed set of commands and one seminar (solar micro-grids in rural Nepal),
 * and answers in the same tagged format the copy-a-prompt tier asks an AI for
 * (slides-prompt.ts). The chat streams the reply with the writer's demoStream
 * and puts in each slide as its block finishes, so a real provider would only
 * replace this file.
 */

/** What the chat offers as one-tap commands. */
export const slidesDemoCommands = [
  "Make a seminar on solar micro-grids in rural Nepal",
  "Make every slide shorter",
  "Add speaker notes",
  "Add a slide with one big number",
  "Which slides are still empty?",
] as const;

/** What the slides in a reply do to the deck. */
export type SlidesDemoMode =
  /** They become the deck (the title slide keeps who presents). */
  | "replace"
  /** They go in before the closing slide. */
  | "insert"
  /** Their notes go on the deck's slides with the same title that have none. */
  | "notes";

/** The agent's answer to one message. */
export type SlidesDemoTurn = {
  /** What it says first. */
  say: string;
  /** The slides it writes, in the tagged format; "" when it only talks. */
  reply: string;
  mode: SlidesDemoMode;
};

type DemoSlide = { layout: string; title: string; points?: string[]; columns?: [string, string[]][]; value?: string };

/** The seminar, as the demo writes it the first time. */
const seminar: DemoSlide[] = [
  {
    layout: "title",
    title: "Solar Micro-grids in Rural Nepal",
    points: ["How small solar grids bring power to villages the national line doesn't reach"],
  },
  {
    layout: "points",
    title: "What we'll cover",
    points: [
      "What a solar micro-grid is",
      "Why hill and mountain villages need them",
      "How one works, from panel to plug",
      "Where Nepal uses them today",
      "What they do well, and where they fall short",
    ],
  },
  {
    layout: "points",
    title: "What a micro-grid is",
    points: [
      "A small power network that serves one village, or a few close together",
      "Solar panels charge a bank of batteries during the day",
      "Wires on poles carry the power to homes, the school and the shops",
      "It runs on its own, with no link to the national grid",
    ],
  },
  {
    layout: "points",
    title: "Why it matters",
    points: [
      "Many villages are days' walk from the nearest grid line [check: how many households have no grid power]",
      "Taking the line over ridges costs more than a village can ever repay",
      "Kerosene lamps and diesel generators are costly, smoky and need fuel carried in",
      "Light after dark means more hours for study, work and the health post",
    ],
  },
  { layout: "section", title: "How it works", points: ["From sunlight to a light bulb"] },
  {
    layout: "points",
    title: "From panel to plug",
    points: [
      "Panels on a frame face south and catch the sun",
      "A charge controller keeps the batteries from overcharging",
      "The batteries hold power for the evening and for cloudy days",
      "An inverter turns it into the same 230 volts the grid gives",
      "A meter at each house shows what the family uses",
    ],
  },
  {
    layout: "points",
    title: "Where Nepal uses them",
    points: [
      "Villages in Humla, Dolpa and Mugu with no road [check: named projects and years]",
      "Health posts that keep vaccines cold",
      "Schools that run computers and evening classes",
      "Many built with the Alternative Energy Promotion Centre (AEPC) [check: AEPC's role]",
    ],
  },
  {
    layout: "columns",
    title: "Strengths and limits",
    columns: [
      [
        "What works",
        ["Clean power, with no fuel to carry in", "Built in months, not years", "Run by a committee from the village"],
      ],
      [
        "What doesn't, yet",
        [
          "Batteries wear out and cost a lot to replace [check: how many years]",
          "Monsoon clouds cut the output for weeks",
          "Too little power for mills or welding",
        ],
      ],
    ],
  },
  {
    layout: "points",
    title: "Summary",
    points: [
      "A micro-grid is a small solar power network for one village",
      "It reaches places the national grid can't, at a cost they can pay",
      "The batteries and the upkeep are the hard part, not the panels",
    ],
  },
  {
    layout: "points",
    title: "References",
    points: ["[check: AEPC's report on mini-grids, with its year]", "[check: a paper on micro-grids in Nepal]"],
  },
  { layout: "end", title: "Thank you", points: ["Questions?"] },
];

/** The same seminar with every slide cut down. */
const shorter: DemoSlide[] = [
  { layout: "title", title: "Solar Micro-grids in Rural Nepal", points: ["Power for villages off the grid"] },
  {
    layout: "points",
    title: "What we'll cover",
    points: ["What a micro-grid is", "How it works", "Where it's used, and its limits"],
  },
  {
    layout: "points",
    title: "What a micro-grid is",
    points: ["A small power network for one village", "Solar panels and batteries", "No link to the national grid"],
  },
  {
    layout: "points",
    title: "Why it matters",
    points: ["Grid lines don't reach many villages", "Kerosene and diesel cost a lot", "Light after dark"],
  },
  { layout: "section", title: "How it works", points: [] },
  {
    layout: "points",
    title: "From panel to plug",
    points: ["Panels charge batteries by day", "An inverter gives 230 volts", "A meter at each house"],
  },
  {
    layout: "points",
    title: "Where Nepal uses them",
    points: ["Remote villages in Karnali [check: named projects]", "Health posts and schools"],
  },
  {
    layout: "columns",
    title: "Strengths and limits",
    columns: [
      ["What works", ["Clean, no fuel", "Quick to build"]],
      ["What doesn't, yet", ["Costly batteries", "Weak in the monsoon"]],
    ],
  },
  {
    layout: "points",
    title: "Summary",
    points: ["Power where the grid can't go", "Batteries are the hard part"],
  },
  {
    layout: "points",
    title: "References",
    points: ["[check: AEPC's report on mini-grids, with its year]"],
  },
  { layout: "end", title: "Thank you", points: ["Questions?"] },
];

/** What to say on each of the seminar's slides, by title. */
const notes: Record<string, string> = {
  "Solar Micro-grids in Rural Nepal": "Greet the class and say in one line what the talk is about.",
  "What we'll cover": "Read the list quickly; it tells them how long you'll be.",
  "What a micro-grid is":
    "Keep it plain: a village-sized power network. If there's a photo of one, this is the slide for it.",
  "Why it matters": "Give one real village you know of. Check the number before the day.",
  "How it works": "Pause for a moment: the next slides are the main part.",
  "From panel to plug": "Walk through it in the order the power flows: panel, controller, battery, inverter, house.",
  "Where Nepal uses them": "Name one project and the year it started, if you found one.",
  "Strengths and limits": "Be fair to both sides; a question on the limits is likely.",
  Summary: "Slow down here: these are the three things you want them to remember.",
  References: "No need to read these out.",
  "Thank you": "Ask for questions, and thank your teacher.",
};

const extra: DemoSlide = {
  layout: "stat",
  title: "Homes still off the grid",
  value: "[check: a real figure]",
  points: ["of homes in the districts we looked at have no grid power"],
};

/** A demo slide in the tagged format. */
function tagged(slide: DemoSlide, note?: string): string {
  const lines = [`@@ ${slide.layout}`, `# ${slide.title}`];
  if (slide.value) lines.push(`= ${slide.value}`);
  for (const [heading, points] of slide.columns ?? []) lines.push(`## ${heading}`, ...points.map((p) => `- ${p}`));
  for (const point of slide.points ?? []) lines.push(`- ${point}`);
  if (note) lines.push(`> ${note}`);
  return lines.join("\n");
}

const replyOf = (slides: DemoSlide[], withNotes = false) =>
  slides.map((slide) => tagged(slide, withNotes ? notes[slide.title] : undefined)).join("\n\n") + "\n";

const say = (text: string): SlidesDemoTurn => ({ say: text, reply: "", mode: "replace" });

const can = [
  "In this demo I can:",
  "- make a seminar on solar micro-grids in rural Nepal",
  "- make every slide shorter",
  "- add speaker notes",
  "- add a slide with one big number",
  "- tell you which slides are still empty",
].join("\n");

const key = (title: string) => title.trim().toLowerCase();

/** Whether these slides are the demo's seminar (enough of its titles), so its canned changes fit them. */
export function isDemoDeck(slides: Slide[]) {
  const titles = new Set(seminar.map((slide) => key(slide.title)));
  return slides.filter((slide) => titles.has(key(slide.title))).length >= 4;
}

/** A slide with nothing on it yet but its title (or not even that). */
export function emptySlide(slide: Slide) {
  switch (slide.layout) {
    case "title":
    case "end":
      return !slide.title.trim();
    case "section":
      return !slide.title.trim();
    case "columns":
      return !(slide.columns ?? []).some((column) => column.points.some((point) => point.trim()));
    case "stat":
      return !slide.value?.trim();
    case "quote":
      return !slide.title.trim();
    case "picture":
    case "photo":
      return (
        !slide.image?.id &&
        !slide.image?.alt.trim() &&
        !slide.title.trim() &&
        !slide.points.some((point) => point.trim())
      );
    default:
      return !slide.points.some((point) => point.trim());
  }
}

/** The agent's answer to `message`, for the slides as they are now. */
export function slidesDemoTurn(slides: Slide[], message: string): SlidesDemoTurn {
  const text = message.toLowerCase();
  const ours = isDemoDeck(slides);
  const notOurs =
    "In this demo I can only change the solar micro-grids seminar I write. Ask me to make it first; it replaces these slides, and Undo brings them back.";

  if (/\b(empty|missing|remain)\b/.test(text)) {
    const empty = slides.map((slide, index) => ({ slide, number: index + 1 })).filter(({ slide }) => emptySlide(slide));
    if (slides.length === 0) return say("There are no slides yet. Ask me to make the seminar.");
    if (empty.length === 0) return say(`Every one of the ${slides.length} slides has something on it. Nothing left!`);
    return say(
      [
        `${empty.length} of the ${slides.length} slides ${empty.length === 1 ? "is" : "are"} still empty:`,
        ...empty.slice(0, 8).map(({ slide, number }) => `- Slide ${number}: ${slide.title.trim() || "Untitled"}`),
        ...(empty.length > 8 ? [`- and ${empty.length - 8} more`] : []),
      ].join("\n"),
    );
  }

  if (/\bnotes?\b|\bspeaker\b|\bwhat (do i|to) say\b/.test(text)) {
    if (!ours) return say(notOurs);
    return {
      say: "Here are notes for each slide: what to say, or what to watch out for. Slides with notes of your own keep them. They show under the slide in Present mode (N), and go in the PowerPoint.",
      reply: replyOf(seminar, true)
        .split("\n\n")
        .filter((block) => block.includes("\n> "))
        .join("\n\n"),
      mode: "notes",
    };
  }

  if (/\b(short|shorter|shorten|less|fewer|cut|trim|brief|minimal)\b/.test(text)) {
    if (!ours) return say(notOurs);
    return {
      say: "Here it is cut down: the same slides, two or three short points on each. Say the rest out loud.",
      reply: replyOf(shorter),
      mode: "replace",
    };
  }

  if (/\b(number|stat|statistic|figure|big)\b/.test(text)) {
    return {
      say: "Here's a big-number slide, before the closing one. I don't know the real figure, so it says [check]: put in one you can cite.",
      reply: replyOf([extra]),
      mode: "insert",
    };
  }

  if (/\b(solar|micro-?grids?|mini-?grids?)\b/.test(text)) {
    return {
      say: "Here's a seminar on solar micro-grids, slide by slide. The words are mine; the look is your style. I've left [check] where you need a real number or source.",
      reply: replyOf(seminar),
      mode: "replace",
    };
  }

  if (/\b(make|write|create|seminar|presentation|slides?|deck|topic)\b/.test(text))
    return say(
      [
        "Happy to. What's the topic, and who is it for?",
        "(This demo knows one topic. Try: “Make a seminar on solar micro-grids in rural Nepal.”)",
      ].join("\n"),
    );

  if (/^\s*(hi|hello|hey|namaste)\b/.test(text)) return say(`Hi! I write the words on your slides.\n${can}`);

  return say(`I can't do that one yet: I'm a demo with a fixed set of commands.\n${can}`);
}

/**
 * Reads a reply as it streams, a slide at a time: a slide's block is finished
 * when the next "@@" line starts, and the last one when the stream ends.
 */
export function slidesReplyReader() {
  let text = "";
  let taken = 0;
  const blocks = () => text.split(/\n(?=@@)/).filter((block) => block.trimStart().startsWith("@@"));
  return {
    /** Adds what came in; returns the blocks it finished. */
    push(piece: string): string[] {
      text += piece;
      const all = blocks();
      // The last block may still be coming.
      const finished = all.slice(taken, -1);
      taken += finished.length;
      return finished;
    },
    /** The block coming in now: its layout and its title so far. */
    writing(): { layout: string; title: string } | null {
      const last = blocks().at(taken);
      if (!last) return null;
      const lines = last.split("\n");
      const title = lines.find((line) => line.startsWith("# "))?.slice(2) ?? "";
      return { layout: lines[0].replace(/^@@\s*/, "").trim(), title };
    },
    /** The stream ended: the last block, if there is one. */
    end(): string[] {
      const rest = blocks().slice(taken);
      taken += rest.length;
      return rest;
    },
  };
}

/** One of the reply's slides, put in the deck: which slide it landed on, and the notes it wrote there (notes mode). */
export type Landed = { id: string; notes?: string };

/**
 * The slide in one finished block of the reply, read once (so its id stays the
 * same however often it's placed). A title slide keeps who presents from the
 * deck as it was before the reply (`before`); notes mode keeps only the title
 * and the notes, to find the slide they're for.
 */
export function readBlock(mode: SlidesDemoMode, block: string, before: Slide[]): Slide | null {
  const [slide] = mode === "notes" ? parseSlidesReply(block) : slidesFromReply(block, before);
  if (!slide || (mode === "notes" && !slide.notes)) return null;
  return slide;
}

/**
 * The deck with one of the reply's slides in it; `first` says whether it's the
 * reply's first. Null when it changes nothing (notes for a slide that has
 * some already, or isn't in the deck). Pure, so it can run in a state update.
 */
export function landSlide(
  mode: SlidesDemoMode,
  current: Slide[],
  slide: Slide,
  first: boolean,
): { slides: Slide[]; landed: Landed } | null {
  if (mode === "notes") {
    const target = current.find((each) => key(each.title) === key(slide.title) && !each.notes?.trim());
    if (!target) return null;
    return {
      slides: current.map((each) => (each.id === target.id ? { ...each, notes: slide.notes } : each)),
      landed: { id: target.id, notes: slide.notes },
    };
  }
  if (mode === "replace") return { slides: first ? [slide] : [...current, slide], landed: { id: slide.id } };
  const closing = current.at(-1)?.layout === "end" ? current.length - 1 : current.length;
  return { slides: [...current.slice(0, closing), slide, ...current.slice(closing)], landed: { id: slide.id } };
}

/**
 * The deck with a reply taken back: a replaced deck comes back as it was;
 * inserted slides go; notes it wrote go, unless the student has changed them since.
 */
export function undoReply(mode: SlidesDemoMode, current: Slide[], before: Slide[], landed: Landed[]): Slide[] {
  if (mode === "replace") return before;
  if (mode === "insert") {
    const ids = new Set(landed.map((each) => each.id));
    return current.filter((slide) => !ids.has(slide.id));
  }
  const wrote = new Map(landed.map((each) => [each.id, each.notes]));
  return current.map((slide) =>
    wrote.has(slide.id) && slide.notes === wrote.get(slide.id)
      ? { ...slide, notes: before.find((was) => was.id === slide.id)?.notes ?? "" }
      : slide,
  );
}

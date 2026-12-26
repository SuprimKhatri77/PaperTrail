import { newSlide, type Slide, slideLimits, type TextLayout, textLayouts } from "./slides";

/*
 * The Slides tool's starting points and its copy-a-prompt tier. A structure
 * is an outline of slides to start from (a seminar, a case study, a paper
 * review, a project pitch), filled in by hand or by the student's own AI
 * (ChatGPT, Claude, Gemini). The prompt asks the AI for the words only, in a
 * strict tagged format, never for a design: the deck's style does all of the
 * look, so the slides don't come out looking AI-made and the style can change
 * after pasting. The prompt also bans the usual tells of AI writing and asks
 * for placeholders rather than made-up numbers.
 *
 * Tagged lines rather than JSON, as the writer's agent.ts: a reply cut off
 * halfway still gives the slides that came. The prompt holds no personal
 * data: names, roll numbers and teachers go on the title slide in the app.
 */

export type StructureKey = "blank" | "seminar" | "case" | "paper" | "pitch" | "deck";

/** One slide of a structure: its layout, its title and what goes on it (the prompt's guide, and the notes). */
type Stub = { layout: TextLayout; title: string; about: string };

export type Structure = { key: StructureKey; name: string; hint: string; slides: Stub[] };

const title = (about: string): Stub => ({ layout: "title", title: "", about });
const thanks: Stub = { layout: "end", title: "Thank you", about: "Thanks, and an invitation to ask questions." };

export const structures: Structure[] = [
  {
    key: "seminar",
    name: "Seminar or topic",
    hint: "Explain a topic to the class: what it is, how it works, where it's used.",
    slides: [
      title("The topic's name, and one line on what the talk covers."),
      { layout: "points", title: "What we'll cover", about: "The parts of the talk, in order." },
      { layout: "points", title: "What it is", about: "A plain definition and where it came from." },
      { layout: "points", title: "Why it matters", about: "The problem it solves, for whom." },
      { layout: "section", title: "How it works", about: "A section break before the main part." },
      { layout: "points", title: "How it works", about: "The main idea, step by step." },
      { layout: "points", title: "Where it's used", about: "Real examples, from Nepal where one fits." },
      {
        layout: "columns",
        title: "Strengths and limits",
        about: "Two columns: what it does well, and where it falls short.",
      },
      { layout: "points", title: "Summary", about: "Three things to remember." },
      { layout: "points", title: "References", about: "The sources, one a line." },
      thanks,
    ],
  },
  {
    key: "case",
    name: "Case study",
    hint: "Look at one company or event: the situation, what was done, and what came of it.",
    slides: [
      title("The case's name, and one line on what it's about."),
      { layout: "points", title: "Background", about: "The company or place, and the situation." },
      { layout: "points", title: "The problem", about: "What went wrong or needed solving." },
      { layout: "points", title: "What they did", about: "The decisions and actions, in order." },
      { layout: "stat", title: "The result", about: "One number that shows the outcome, and what it means." },
      { layout: "columns", title: "What worked and what didn't", about: "Two columns." },
      { layout: "points", title: "Lessons", about: "What others can learn from it." },
      { layout: "points", title: "Conclusion", about: "The short answer to the case." },
      thanks,
    ],
  },
  {
    key: "paper",
    name: "Paper review",
    hint: "Present a research paper or a book chapter: the question, the method, the findings, your take.",
    slides: [
      title("The paper's title, and its authors and year as a line under it."),
      { layout: "points", title: "The question", about: "What the paper sets out to find." },
      { layout: "points", title: "How they did it", about: "The method, the data, the setup." },
      { layout: "stat", title: "The main finding", about: "The key result as one number, and what it means." },
      { layout: "points", title: "Other findings", about: "The rest of the results." },
      { layout: "columns", title: "Strengths and weaknesses", about: "Two columns." },
      { layout: "quote", title: "", about: "One sentence from the paper worth reading out, and where it's from." },
      { layout: "points", title: "Our take", about: "What the presenters think, and open questions." },
      thanks,
    ],
  },
  {
    key: "pitch",
    name: "Project idea pitch",
    hint: "Pitch a project or a startup idea: the problem, who has it, your solution and the plan.",
    slides: [
      title("The project's name, and its one-line pitch."),
      { layout: "points", title: "The problem", about: "What's wrong today, in the users' words." },
      { layout: "stat", title: "How many it affects", about: "One number for the size of the problem." },
      { layout: "points", title: "Our solution", about: "What it is and what it does." },
      { layout: "points", title: "How it works", about: "The main features or steps." },
      { layout: "columns", title: "Today and with it", about: "Two columns: how things are now, and with it." },
      { layout: "points", title: "The plan", about: "The steps and a rough timeline." },
      { layout: "points", title: "What we need", about: "Help, money, data or time." },
      thanks,
    ],
  },
];

export const blankStructure: Structure = {
  key: "blank",
  name: "Blank",
  hint: "A title slide, one slide of points and a closing one.",
  slides: [title("The presentation's title."), { layout: "points", title: "", about: "" }, thanks],
};

export const structureOf = (key: StructureKey) =>
  key === "blank" ? blankStructure : (structures.find((each) => each.key === key) ?? blankStructure);

const deckAbout: Partial<Record<TextLayout, string>> = {
  title: "The presentation's title.",
  section: "A short section name.",
  end: "Thanks, and an invitation to ask questions.",
};

/**
 * The open deck as an outline, for asking the AI to write (or rewrite) the slides already there: each slide's layout
 * and title, and the start of what it says now. The title slide's names (Presented by, Presented to) stay out: the
 * prompt holds no personal data. Null when the deck has nothing written to follow.
 */
export function deckStructure(slides: Slide[]): Structure | null {
  if (!slides.some((slide) => slide.title.trim() || slide.points.some((point) => point.trim()))) return null;
  const stubs = slides.slice(0, slideCount.max).map((slide): Stub => {
    const layout = (textLayouts as readonly string[]).includes(slide.layout) ? (slide.layout as TextLayout) : "points";
    const said = slide.points
      .map((point) => point.trim())
      .filter(Boolean)
      .slice(0, 3)
      .map((point) => (point.length > 80 ? `${point.slice(0, 79)}…` : point));
    const about = deckAbout[layout] ?? (slide.title.trim() ? "Keep this slide's subject." : "A slide that fits here.");
    return {
      layout,
      title: slide.title.trim().replace(/"/g, "'"),
      about: said.length > 0 ? `${about} It says now: ${said.join("; ")}.` : about,
    };
  });
  return { key: "deck", name: "My slides", hint: "The slides open now, in their order.", slides: stubs };
}

/** The slides a structure starts as: its titles filled in, the rest empty for the student. */
export function structureSlides(structure: Structure): Slide[] {
  return structure.slides.map((stub) => ({ ...newSlide(stub.layout), title: stub.title }));
}

export type Density = "minimal" | "standard" | "detailed";

export const densities: { value: Density; label: string; hint: string }[] = [
  { value: "minimal", label: "Minimal", hint: "Few words a slide: you do the talking." },
  { value: "standard", label: "Standard", hint: "A few short points a slide." },
  { value: "detailed", label: "Detailed", hint: "More on each slide, for a class that reads along." },
];

const densityRules: Record<Density, string> = {
  minimal: "At most 3 points a slide, each at most 8 words.",
  standard: "At most 5 points a slide, each at most 12 words.",
  detailed: "At most 6 points a slide, each at most 18 words.",
};

export type PromptOptions = {
  /** What the presentation is about; empty leaves a line for the student to fill in the AI's box. */
  topic: string;
  /** The course or the occasion, e.g. "Software Engineering, BCA 4th semester". */
  course: string;
  slides: number;
  density: Density;
  structure: Structure;
};

/** Fewest and most slides the prompt asks for. */
export const slideCount = { min: 4, max: 30 } as const;

/** Words agents lean on that make slides read as AI-written. */
export const bannedWords = [
  "delve",
  "unlock",
  "unleash",
  "harness",
  "revolutionize",
  "revolutionise",
  "game-changer",
  "game changer",
  "landscape",
  "tapestry",
  "realm",
  "seamless",
  "robust",
  "cutting-edge",
  "leverage",
  "elevate",
  "embark",
  "journey",
  "pivotal",
  "paramount",
  "transformative",
  "in today's fast-paced world",
  "in conclusion",
  "let's dive in",
];

/**
 * The prompt for the student's own AI: the format, the outline to follow,
 * and the rules for words that read like a person's.
 */
export function slidesPrompt(options: PromptOptions): string {
  const count = Math.min(slideCount.max, Math.max(slideCount.min, Math.round(options.slides)));
  const topic = options.topic.trim();
  const course = options.course.trim();
  const outline = options.structure.slides
    .filter((stub) => stub.about)
    .map((stub, index) => `${index + 1}. ${stub.layout}${stub.title ? ` "${stub.title}"` : ""}: ${stub.about}`)
    .join("\n");
  return `You are helping a college student in Nepal write the words for a class presentation. Write the content of every slide. Don't design anything: the slides' look is done by the app the student pastes your reply into.

Topic: ${topic || "[the student tells you the topic below]"}${course ? `\nCourse or occasion: ${course}` : ""}
Slides: exactly ${count}, counting the title slide and the closing one.

Follow this outline. Merge, split or drop its slides to make exactly ${count}, keeping its order and its first and last slides:
${outline}

Reply with every slide in ONE code block, nothing before or after it. Each slide starts with a line "@@ " and its layout, then its lines:
- "# " the slide's title (for a quote slide: the quote itself)
- "- " one point, or one line of text (for a quote slide: who said it and when)
- "## " a column's heading (two-columns slides only: two headings, each followed by its points)
- "= " the big number (big-number slides only, short: "68%", "3x", "Rs 1.2 lakh")
- "! " what a picture should show (picture slides only: one plain line, e.g. "a photo of a village micro-grid control box")
- "> " what the presenter says on this slide (one or two sentences, never shown on the slide)

The layouts:
- @@ title: the presentation's title, and at most one "- " line under it. No names, roll numbers or teachers: the student adds those.
- @@ points: a title and its points.
- @@ columns: a title, then "## " and points for the left column, then "## " and points for the right one.
- @@ stat: a title, "= " the number, and one or two "- " lines saying what it means.
- @@ quote: "# " the quote, "- " who said it.
- @@ section: a short section name, and at most one "- " line.
- @@ end: "# Thank you" or a closing question, and at most one "- " line.
- @@ picture: a title, two to four short "- " points, and "! " what the picture beside them should show. The student adds the picture in the app.
- @@ photo: a title, and "! " what the full-slide picture should show.
- @@ table: a title, then one "- " line a row with its cells split by " | ": the first row is the header, at most 6 columns and 8 rows, e.g. "- Option | Cost | Months to build". Only for facts that compare in columns.
- @@ timeline: a title, then one "- " line a step, as "- when | what", at most 6 steps, e.g. "- Week 1 | Survey the villages".

Where a picture would help (a place, a device, a person, a step in a process), make one or two of the slides @@ picture or @@ photo (they count in the exact number). Don't use more than two, and never ask for a chart or a logo.

An example of the format (not of the content):
\`\`\`
@@ title
# Solar Power in Rural Nepal
- How small grids reach villages the national grid doesn't
> Introduce the topic and why we picked it.
@@ stat
# Homes without grid power
= [check: a real figure]
- in the districts we looked at
> Explain where the number comes from.
@@ columns
# Grid and micro-grid
## National grid
- Cheap where it reaches
## Micro-grid
- Built in a few months
@@ end
# Thank you
- Questions?
\`\`\`

How to write:
- ${densityRules[options.density]}
- Plain, simple English a classmate would use. Short points, not sentences: no full stop at the end of a point.
- Titles are short plain statements or questions, at most 8 words, with no colon in them.
- Be specific: real names, places, years and examples. Examples from Nepal are welcome where they fit.
- Never make up a number, a date, a quote or a source. When a slide needs one you aren't sure of, write [check: what's needed] instead.
- No emoji, no exclamation marks, no em dashes, no bold or italics, no hashtags.
- Don't use these words or phrases: ${bannedWords.join(", ")}.
- Don't start points with "It is", "This is" or "There are".
${topic ? "" : "\nThe student will now tell you the topic of the presentation. Wait for it, then reply in the format above.\n"}`;
}

/*
 * Reading the reply. Lenient: the code fences, any words before the first
 * "@@" and lines it doesn't know are dropped; an unknown layout becomes a
 * points slide; bullets written as "* " or "• " count as "- ".
 */

const layoutAliases: Record<string, TextLayout> = {
  title: "title",
  cover: "title",
  points: "points",
  bullets: "points",
  list: "points",
  content: "points",
  columns: "columns",
  "two-columns": "columns",
  "two columns": "columns",
  compare: "columns",
  comparison: "columns",
  stat: "stat",
  number: "stat",
  "big-number": "stat",
  "big number": "stat",
  quote: "quote",
  section: "section",
  "section break": "section",
  end: "end",
  closing: "end",
  "thank you": "end",
  picture: "picture",
  image: "picture",
  "picture and text": "picture",
  "image and text": "picture",
  photo: "photo",
  "full picture": "photo",
  "full image": "photo",
  "full photo": "photo",
  table: "table",
  timeline: "timeline",
  schedule: "timeline",
  steps: "timeline",
};

/** A line of the reply without its markdown dressing (bold, italics, trailing full stop on a point). */
const tidy = (text: string) =>
  text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|\s)[*_](\S.*?\S|\S)[*_](?=\s|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

/** The slides in an AI's reply, in order; none when it has no "@@" slide in it. */
export function parseSlidesReply(reply: string): Slide[] {
  const slides: Slide[] = [];
  let slide: Slide | null = null;
  let column = -1;
  let notes: string[] = [];

  const finish = () => {
    if (!slide) return;
    if (notes.length > 0) slide.notes = notes.join(" ").slice(0, slideLimits.notes);
    const empty =
      !slide.title &&
      slide.points.length === 0 &&
      !slide.value &&
      !slide.image?.alt &&
      !slide.columns?.some((each) => each.title || each.points.length > 0);
    if (!empty) slides.push(slide);
    slide = null;
    notes = [];
  };

  for (const raw of reply.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("```")) continue;
    const header = line.match(/^@@\s*(.*)$/);
    if (header) {
      finish();
      const name = header[1]
        .toLowerCase()
        .replace(/[^a-z -]/g, "")
        .trim();
      const layout = layoutAliases[name] ?? (textLayouts as readonly string[]).find((each) => each === name);
      slide = { ...newSlide((layout as TextLayout | undefined) ?? "points"), title: "" };
      column = -1;
      continue;
    }
    if (!slide) continue;
    const current: Slide = slide;
    if (line.startsWith("## ")) {
      if (current.layout !== "columns") continue;
      column = Math.min(column + 1, 1);
      const columns = current.columns ?? [];
      columns[column] = { title: tidy(line.slice(3)).slice(0, slideLimits.title), points: [] };
      current.columns = columns;
    } else if (line.startsWith("# ")) {
      current.title = tidy(line.slice(2))
        .replace(/^["“]|["”]$/g, "")
        .slice(0, slideLimits.title);
    } else if (/^[-*•]\s+/.test(line)) {
      const text = tidy(line.replace(/^[-*•]\s+/, ""))
        .replace(/(?<!\.)\.$/, "")
        .slice(0, slideLimits.point);
      if (!text) continue;
      const target = current.layout === "columns" && column >= 0 ? current.columns?.[column]?.points : current.points;
      if (target && target.length < slideLimits.points) target.push(text);
    } else if (line.startsWith("= ")) {
      if (current.layout === "stat") current.value = tidy(line.slice(2)).slice(0, slideLimits.value);
    } else if (line.startsWith("!")) {
      const alt = tidy(line.replace(/^!\s*/, "")).slice(0, slideLimits.alt);
      if (alt && (current.layout === "picture" || current.layout === "photo")) current.image = { alt };
    } else if (line.startsWith(">")) {
      const text = tidy(line.replace(/^>\s*/, ""));
      if (text) notes.push(text);
    }
  }
  finish();
  return slides.slice(0, 200);
}

/**
 * The slides a reply gives, with the student's own title-slide details kept:
 * the line above the title (else the course the prompt was made for),
 * Presented by and Presented to stay as they were on the deck's title slide
 * (the prompt never asks the AI for them).
 */
export function slidesFromReply(reply: string, current: Slide[], course = ""): Slide[] {
  const own = current.find((slide) => slide.layout === "title");
  return parseSlidesReply(reply).map((slide) =>
    slide.layout === "title"
      ? {
          ...slide,
          kicker: own?.kicker?.trim() || course.trim().slice(0, slideLimits.kicker),
          by: own?.by ?? [],
          to: own?.to ?? [],
        }
      : slide,
  );
}

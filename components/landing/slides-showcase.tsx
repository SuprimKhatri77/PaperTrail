import { SlideView } from "@/components/project-docs/slide-view";
import {
  layoutNames,
  markPresets,
  type Slide,
  type SlideStyle,
  type SlideTheme,
  slideStyles,
  styleLooks,
} from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";

/*
 * The /slides page's pictures, drawn by the real slide renderer on the server (no script): one class deck, a slide
 * of each layout, as a strip to scroll; and a title slide in each of the eight looks. The page puts slideCss on once.
 */

const project = "Plastic in Phewa Lake";

const deck: Slide[] = [
  {
    id: "title",
    layout: "title",
    title: project,
    kicker: "Environmental Science · Semester II",
    by: ["Sita Gurung, roll no. 14", "Ramesh KC, roll no. 22"],
    to: ["Mr. Hari Sharma"],
    points: [],
  },
  {
    id: "why",
    layout: "points",
    title: "Why it matters",
    points: [
      "The lake gives the valley water, fish and visitors",
      "Plastic washes in from the city's drains every monsoon",
      "Most of it never leaves: it sinks or breaks into bits",
    ],
  },
  {
    id: "columns",
    layout: "columns",
    title: "Two shores",
    points: [],
    columns: [
      { title: "Lakeside", points: ["Bins every 50 m", "Weekly clean-ups", "Little on the shore"] },
      { title: "Inlet", points: ["No bins", "Drains open into it", "Bags in the reeds"] },
    ],
  },
  {
    id: "stat",
    layout: "stat",
    title: "Of what we picked up was plastic",
    value: "62%",
    points: ["40 bags from one morning on the inlet shore"],
  },
  {
    id: "quote",
    layout: "quote",
    title: "We pull more bottles than fish out of the nets now.",
    points: ["A boatman at Baidam"],
  },
  {
    id: "timeline",
    layout: "timeline",
    title: "How we did it",
    points: [
      "Week 1 | Walk the shore",
      "Week 2 | Collect and sort",
      "Week 3 | Weigh and count",
      "Week 4 | Write it up",
    ],
  },
  {
    id: "table",
    layout: "table",
    title: "What we found",
    points: ["Site | Bags | Plastic", "Lakeside | 9 | 41%", "Inlet | 23 | 71%", "Dam side | 8 | 58%"],
  },
  { id: "section", layout: "section", title: "What we can do", points: ["Part three"] },
  { id: "end", layout: "end", title: "Thank you", points: ["Questions?"] },
];

const strip: SlideTheme = { mark: markPresets[0].color, paper: "light", style: "paper" };

/** The sample class deck, a slide of each layout, in a row that scrolls sideways. */
export function LayoutStrip() {
  return (
    <ul
      aria-label="A slide of each layout"
      // Runs from screen edge to screen edge, its first slide in line with the page's column (1180px, padded 1 or 2rem),
      // so the slide cut off at the edge says "scroll". The page clips the sideways overflow (100vw counts a scrollbar).
      className="mx-[calc(var(--edge)*-1)] flex snap-x snap-mandatory scroll-px-(--edge) gap-5 overflow-x-auto px-(--edge) pb-4 [--edge:max(1rem,calc((100vw-1180px)/2+1rem))] [scrollbar-width:thin] sm:gap-6 sm:[--edge:max(2rem,calc((100vw-1180px)/2+2rem))]"
    >
      {deck.map((slide, index) => (
        <li key={slide.id} className="w-[80vw] max-w-[440px] shrink-0 snap-start sm:w-[440px]">
          <figure className="grid gap-3">
            <div aria-hidden>
              <SlideView
                slide={slide}
                number={index + 1}
                total={deck.length}
                project={project}
                defaultKicker=""
                theme={strip}
                className="shadow-float"
              />
            </div>
            <figcaption className="flex items-baseline gap-2.5 text-[13.5px] text-ink">
              <span className="font-mono text-[11px] text-ink-muted">{String(index + 1).padStart(2, "0")}</span>
              {layoutNames[slide.layout]}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}

/** Each look's sample: its own highlight and paper, so the eight read as eight. */
const lookThemes: Record<SlideStyle, Omit<SlideTheme, "style">> = {
  paper: { mark: "F1F47E", paper: "light" },
  editorial: { mark: "FBCFE8", paper: "light" },
  bold: { mark: "BFDBFE", paper: "light" },
  grid: { mark: "B7F0C8", paper: "light" },
  campus: { mark: "FED7AA", paper: "light" },
  minimal: { mark: "DDD6FE", paper: "light" },
  chalk: { mark: "F1F47E", paper: "dark" },
  split: { mark: "B7F0C8", paper: "dark" },
};

const lookSlide: Slide = {
  id: "look",
  layout: "title",
  title: project,
  kicker: "Environmental Science",
  by: ["Sita Gurung", "Ramesh KC"],
  points: [],
};

/** A title slide in each of the eight looks, with the look's name and what it's like. */
export function LookGrid() {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
      {slideStyles.map((style, index) => (
        <li key={style} className={cn("lp-reveal grid content-start gap-3", index % 2 === 1 && "lg:mt-10")}>
          <div aria-hidden>
            <SlideView
              slide={lookSlide}
              number={1}
              total={12}
              project={project}
              theme={{ ...lookThemes[style], style }}
              className="shadow-float"
            />
          </div>
          <div className="grid gap-1">
            <p className="flex items-baseline gap-2.5 text-[15px] font-medium text-ink">
              <span className="font-mono text-[11px] font-normal text-ink-muted">
                {String(index + 1).padStart(2, "0")}
              </span>
              {styleLooks[style].name}
            </p>
            <p className="text-[12px] leading-relaxed text-ink-soft sm:text-[13px]">{styleLooks[style].description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

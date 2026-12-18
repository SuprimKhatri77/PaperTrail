import {
  type FigureBlock,
  figureBlock,
  maxUseCaseActors,
  maxUseCases,
  newId,
  type Section,
  type UseCase,
  type UseCaseActor,
  type UseCaseDiagram,
  type UseCaseRelation,
  type UseCaseSide,
} from "./model";

/*
 * A use case diagram figure: the system's box with its use cases as ovals,
 * the actors standing beside it, a line from each actor to every case it
 * uses, and dashed «include» / «extend» arrows between cases. The student
 * fills in lists; this lays them out the same way every time:
 *
 * - The cases go down the middle of the box in the order they're listed,
 *   moved only to keep each actor's cases together (orderCases).
 * - A case only reached through «include» or «extend» (no actor uses it
 *   directly) goes in a second column, level with the cases it belongs to.
 * - Each actor stands on its side level with the cases it uses, so lines
 *   cross as little as they can.
 *
 * The drawing is an SVG (drawUseCases), the same one in the pages and in Word.
 * Its units are CSS pixels at 96 per inch: the text width is 554 across.
 */

/** The text width on A4 with 1.5" + 1" side margins, in CSS pixels. */
export const diagramWidth = 554;
/** The tallest a diagram is printed (like a figure's image); taller ones are drawn smaller. */
export const maxDiagramHeight = 7.5 * 96;

const FONT_SIZE = 13;
const LINE = 15;
const LABEL_SIZE = 11;
const PAD = 6;
const ACTOR_COLUMN = 100;
/** The stick figure's height, and where its arms are (where lines start), from the top of the actor. */
const FIGURE_HEIGHT = 54;
const ARMS = 22;
const NAME_LINE = 14;
const CASE_GAP = 14;
const ACTOR_GAP = 12;

function actor(name: string, side: UseCaseSide): UseCaseActor {
  return { id: newId(), name, side };
}

/** What a new diagram starts with: two actors and the cases most systems have, for the student to change. */
export function defaultUseCase(): UseCaseDiagram {
  const user = actor("User", "left");
  const admin = actor("Admin", "right");
  const makeCase = (name: string, ...actors: UseCaseActor[]): UseCase => ({
    id: newId(),
    name,
    actors: actors.map((item) => item.id),
  });
  return {
    kind: "useCase",
    system: "",
    actors: [user, admin],
    cases: [
      makeCase("Register", user),
      makeCase("Update profile", user),
      makeCase("Log in", user, admin),
      makeCase("Manage users", admin),
      makeCase("View reports", admin),
    ],
    relations: [],
  };
}

/**
 * Where a diagram's PNG goes among the images handed to the Word export: the
 * browser draws it (Word shows the SVG; older readers fall back to this).
 */
export const diagramImageKey = (blockId: string) => `diagram:${blockId}`;

/** A figure that is a use case diagram. */
export function figureOfUseCases(caption = "Use Case Diagram"): FigureBlock {
  return { ...figureBlock(caption), width: 100, diagram: defaultUseCase() };
}

/** An actor the document's use case diagrams name, with the names of the cases it uses there. */
export type DiagramActor = { name: string; cases: string[] };

/**
 * The actors the document's use case diagrams name, A to Z, each once (one
 * diagram's "Librarian" is the next one's), with the cases it uses across
 * them: offered when naming an actor, and the starting point of the data
 * flow, class and ER diagrams drawn on the canvas.
 */
export function actorsInDiagrams(sections: Section[]): DiagramActor[] {
  const actors = new Map<string, { name: string; cases: Map<string, string> }>();
  const walk = (list: Section[]) => {
    for (const section of list) {
      for (const block of section.blocks) {
        if (block.type !== "figure" || block.diagram?.kind !== "useCase") continue;
        const { cases } = block.diagram;
        for (const item of block.diagram.actors) {
          const name = item.name.trim();
          if (!name) continue;
          const key = name.toLowerCase();
          const entry = actors.get(key) ?? { name, cases: new Map<string, string>() };
          actors.set(key, entry);
          for (const used of cases) {
            const caseName = used.name.trim();
            if (caseName && used.actors.includes(item.id) && !entry.cases.has(caseName.toLowerCase()))
              entry.cases.set(caseName.toLowerCase(), caseName);
          }
        }
      }
      walk(section.children);
    }
  };
  walk(sections);
  return [...actors.values()]
    .map((entry) => ({ name: entry.name, cases: [...entry.cases.values()] }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** The names of the document's actors (actorsInDiagrams), A to Z. */
export const namesInDiagrams = (sections: Section[]) => actorsInDiagrams(sections).map((actor) => actor.name);

/** Edits to a diagram; each returns a new one. */
export const useCaseEdits = {
  /** A new actor on the side with fewer. */
  addActor(diagram: UseCaseDiagram): UseCaseDiagram {
    if (diagram.actors.length >= maxUseCaseActors) return diagram;
    const left = diagram.actors.filter((item) => item.side === "left").length;
    const side = left <= diagram.actors.length - left ? "left" : "right";
    return { ...diagram, actors: [...diagram.actors, actor("", side)] };
  },

  setActor(diagram: UseCaseDiagram, id: string, patch: Partial<Pick<UseCaseActor, "name" | "side">>): UseCaseDiagram {
    return { ...diagram, actors: diagram.actors.map((item) => (item.id === id ? { ...item, ...patch } : item)) };
  },

  /** Removes an actor and its lines. */
  removeActor(diagram: UseCaseDiagram, id: string): UseCaseDiagram {
    return {
      ...diagram,
      actors: diagram.actors.filter((item) => item.id !== id),
      cases: diagram.cases.map((item) =>
        item.actors.includes(id) ? { ...item, actors: item.actors.filter((other) => other !== id) } : item,
      ),
    };
  },

  /** A new use case at the bottom, used by no one yet. */
  addCase(diagram: UseCaseDiagram): UseCaseDiagram {
    if (diagram.cases.length >= maxUseCases) return diagram;
    return { ...diagram, cases: [...diagram.cases, { id: newId(), name: "", actors: [] }] };
  },

  setCase(diagram: UseCaseDiagram, id: string, patch: Partial<Pick<UseCase, "name">>): UseCaseDiagram {
    return { ...diagram, cases: diagram.cases.map((item) => (item.id === id ? { ...item, ...patch } : item)) };
  },

  /** Whether an actor uses a case: draws or takes away the line between them. */
  setUses(diagram: UseCaseDiagram, caseId: string, actorId: string, uses: boolean): UseCaseDiagram {
    return {
      ...diagram,
      cases: diagram.cases.map((item) => {
        if (item.id !== caseId) return item;
        const actors = item.actors.filter((other) => other !== actorId);
        return { ...item, actors: uses ? [...actors, actorId] : actors };
      }),
    };
  },

  /** Removes a case, and the «include» / «extend» arrows to and from it. */
  removeCase(diagram: UseCaseDiagram, id: string): UseCaseDiagram {
    return {
      ...diagram,
      cases: diagram.cases.filter((item) => item.id !== id),
      relations: diagram.relations.filter((item) => item.from !== id && item.to !== id),
    };
  },

  /** Moves a case up or down one place (the order the box shows them in). */
  moveCase(diagram: UseCaseDiagram, id: string, direction: -1 | 1): UseCaseDiagram {
    const index = diagram.cases.findIndex((item) => item.id === id);
    const to = index + direction;
    if (index === -1 || to < 0 || to >= diagram.cases.length) return diagram;
    const cases = [...diagram.cases];
    [cases[index], cases[to]] = [cases[to], cases[index]];
    return { ...diagram, cases };
  },

  /** A new «include» from the last case to the one before it (the student picks the real ones). */
  addRelation(diagram: UseCaseDiagram): UseCaseDiagram {
    if (diagram.cases.length < 2) return diagram;
    const relation: UseCaseRelation = {
      id: newId(),
      kind: "include",
      from: diagram.cases.at(-2)!.id,
      to: diagram.cases.at(-1)!.id,
    };
    return { ...diagram, relations: [...diagram.relations, relation] };
  },

  setRelation(
    diagram: UseCaseDiagram,
    id: string,
    patch: Partial<Pick<UseCaseRelation, "kind" | "from" | "to">>,
  ): UseCaseDiagram {
    return { ...diagram, relations: diagram.relations.map((item) => (item.id === id ? { ...item, ...patch } : item)) };
  },

  removeRelation(diagram: UseCaseDiagram, id: string): UseCaseDiagram {
    return { ...diagram, relations: diagram.relations.filter((item) => item.id !== id) };
  },
};

/*
 * Text widths, measured roughly: Times New Roman's letters as shares of the
 * font size. Close enough to break names onto lines before they reach the
 * edge of an oval.
 */
function textWidth(text: string, size: number, bold = false) {
  let em = 0;
  for (const char of text) {
    if (/[il.,;:'|!]/.test(char)) em += 0.28;
    else if (char === " ") em += 0.25;
    else if (/[fjrtI()[\]-]/.test(char)) em += 0.34;
    else if (/[mw]/.test(char)) em += 0.74;
    else if (/[MW]/.test(char)) em += 0.9;
    else if (/[A-Z]/.test(char)) em += 0.68;
    else if (/[0-9]/.test(char)) em += 0.5;
    else em += 0.47;
  }
  return em * size * (bold ? 1.07 : 1);
}

/** Breaks text into lines no wider than `width`; a word too long for a line is split. */
export function wrapText(text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size, bold) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // A word wider than the line on its own goes over as many lines as it needs.
    // Cut between letters as they're seen (graphemes), never between a letter and its accent.
    let rest = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(word)].map((part) => part.segment);
    while (textWidth(rest.join(""), size, bold) > width && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && textWidth(rest.slice(0, cut).join(""), size, bold) > width) cut--;
      lines.push(rest.slice(0, cut).join(""));
      rest = rest.slice(cut);
    }
    line = rest.join("");
  }
  if (line) lines.push(line);
  return lines;
}

type Point = { x: number; y: number };

export type UseCaseLayout = {
  width: number;
  height: number;
  box: { x: number; y: number; width: number; height: number; title: string[] };
  actors: { id: string; side: UseCaseSide; x: number; top: number; lines: string[]; hand: Point }[];
  cases: { id: string; cx: number; cy: number; rx: number; ry: number; lines: string[] }[];
  links: { actor: string; case: string; from: Point; to: Point }[];
  relations: {
    id: string;
    kind: UseCaseRelation["kind"];
    /** The dashed line (an SVG path), the open arrowhead at its end, and where the «include» label sits. */
    line: string;
    head: string;
    label: Point & { anchor: "middle" | "start" | "end" };
  }[];
};

/** Where the line from `toward` meets the edge of an oval. */
function ovalEdge(oval: { cx: number; cy: number; rx: number; ry: number }, toward: Point): Point {
  const dx = toward.x - oval.cx;
  const dy = toward.y - oval.cy;
  const scale = 1 / Math.sqrt((dx / oval.rx) ** 2 + (dy / oval.ry) ** 2 || 1);
  return { x: oval.cx + dx * scale, y: oval.cy + dy * scale };
}

/**
 * Stacks boxes between `top` and `bottom`, each as near as it can be to
 * where it wants to be (`want`, its top), in that order, `gap` apart. The
 * room is always enough: the caller sized it from the boxes.
 */
function stack(items: { want: number; height: number }[], top: number, bottom: number, gap: number): number[] {
  const tops: number[] = [];
  items.forEach((item, index) => {
    const after = index === 0 ? top : tops[index - 1] + items[index - 1].height + gap;
    tops.push(Math.max(item.want, after));
  });
  for (let index = items.length - 1; index >= 0; index--) {
    const limit =
      index === items.length - 1 ? bottom - items[index].height : tops[index + 1] - gap - items[index].height;
    tops[index] = Math.max(top, Math.min(tops[index], limit));
  }
  return tops;
}

/**
 * The middle column's order: the student's, with a case moved only where it
 * keeps each actor's cases together (a line to a case further down would run
 * behind the ones between and look joined to them) and puts cases joined by
 * «include» / «extend» next to each other.
 */
export function orderCases(cases: UseCase[], uses: Map<string, string[]>, relations: UseCaseRelation[]): UseCase[] {
  const cost = (order: UseCase[]) => {
    const at = new Map(order.map((item, index) => [item.id, index]));
    const spots = new Map<string, number[]>();
    for (const item of order) {
      for (const actorId of uses.get(item.id) ?? [])
        spots.set(actorId, [...(spots.get(actorId) ?? []), at.get(item.id)!]);
    }
    let total = 0;
    // Cases of other actors' between an actor's first and last.
    for (const list of spots.values()) total += Math.max(...list) - Math.min(...list) + 1 - list.length;
    for (const relation of relations) {
      const from = at.get(relation.from);
      const to = at.get(relation.to);
      if (from !== undefined && to !== undefined) total += Math.abs(from - to) - 1;
    }
    return total;
  };
  let order = cases;
  let best = cost(order);
  for (let pass = 0; pass < 8 && best > 0; pass++) {
    const before = best;
    for (let from = 0; from < order.length; from++) {
      for (let to = 0; to < order.length; to++) {
        if (to === from) continue;
        const moved = order.toSpliced(from, 1).toSpliced(to, 0, order[from]);
        const score = cost(moved);
        if (score < best) [order, best] = [moved, score];
      }
    }
    if (best === before) break;
  }
  return order;
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Lays the diagram out; `title` names the box when the diagram's own system name is empty. */
export function layOutUseCases(diagram: UseCaseDiagram, title: string): UseCaseLayout {
  const actorIds = new Set(diagram.actors.map((item) => item.id));
  const caseIds = new Set(diagram.cases.map((item) => item.id));
  const uses = new Map(
    diagram.cases.map((item) => [item.id, [...new Set(item.actors)].filter((id) => actorIds.has(id))]),
  );
  const relations = diagram.relations.filter(
    (item, index, all) =>
      caseIds.has(item.from) &&
      caseIds.has(item.to) &&
      item.from !== item.to &&
      all.findIndex((other) => other.from === item.from && other.to === item.to) === index,
  );
  const related = new Set(relations.flatMap((item) => [item.from, item.to]));

  const left = diagram.actors.filter((item) => item.side === "left");
  const right = diagram.actors.filter((item) => item.side === "right");

  // A case no actor uses but another case includes or extends goes in a second column, on a side with no actors, so
  // no actor's line runs past it. With actors on both sides it stays in the middle, next to the case it belongs to.
  const freeSide = left.length === 0 || right.length === 0;
  let aside = freeSide ? diagram.cases.filter((item) => uses.get(item.id)!.length === 0 && related.has(item.id)) : [];
  let main = diagram.cases.filter((item) => !aside.includes(item));
  if (main.length === 0) [main, aside] = [aside, []];
  main = orderCases(main, uses, relations);

  const boxX = PAD + (left.length ? ACTOR_COLUMN : 0);
  const boxWidth = diagramWidth - PAD * 2 - (left.length ? ACTOR_COLUMN : 0) - (right.length ? ACTOR_COLUMN : 0);
  const asideLeft = aside.length > 0 && right.length > 0 && left.length === 0;
  const column = aside.length ? boxWidth / 2 : boxWidth;
  const mainX = boxX + (aside.length ? (asideLeft ? column * 1.5 : column / 2) : boxWidth / 2);
  const asideX = boxX + (asideLeft ? column / 2 : column * 1.5);
  const rx = aside.length ? Math.min(95, column / 2 - 22) : Math.min(115, boxWidth / 2 - 16);

  const titleLines = wrapText(diagram.system.trim() || title.trim() || "System", boxWidth - 24, FONT_SIZE, true);
  const titleHeight = 10 + titleLines.length * LINE;
  const contentTop = PAD + titleHeight + 12;

  const sized = (item: UseCase, x: number) => {
    const lines = wrapText(item.name, rx * 1.5, FONT_SIZE);
    return { id: item.id, cx: x, cy: 0, rx, ry: Math.max(20, (Math.max(lines.length, 1) * LINE) / 2 + 9), lines };
  };
  const mainCases = main.map((item) => sized(item, mainX));
  const asideCases = aside.map((item) => sized(item, asideX));
  const actorHeight = (lines: string[]) => FIGURE_HEIGHT + 4 + lines.length * NAME_LINE;
  const named = (item: UseCaseActor) => ({ item, lines: wrapText(item.name, ACTOR_COLUMN - 10, FONT_SIZE) });
  const sides = { left: left.map(named), right: right.map(named) };

  // Two cases joined by an arrow sit further apart, to leave the arrow room.
  const joined = (a: string, b: string) =>
    relations.some((item) => (item.from === a && item.to === b) || (item.from === b && item.to === a));
  const mainGaps = mainCases.slice(1).map((item, index) => CASE_GAP + (joined(mainCases[index].id, item.id) ? 18 : 0));
  const columnHeight = (heights: number[], gap: number) =>
    heights.reduce((sum, height) => sum + height, 0) + gap * Math.max(heights.length - 1, 0);
  const content = Math.max(
    60,
    columnHeight(
      mainCases.map((item) => item.ry * 2),
      0,
    ) + mainGaps.reduce((sum, gap) => sum + gap, 0),
    columnHeight(
      asideCases.map((item) => item.ry * 2),
      CASE_GAP,
    ),
    columnHeight(
      sides.left.map((item) => actorHeight(item.lines)),
      ACTOR_GAP,
    ),
    columnHeight(
      sides.right.map((item) => actorHeight(item.lines)),
      ACTOR_GAP,
    ),
  );
  const contentBottom = contentTop + content;

  // The cases share the height evenly (more room between them when the actors need more height than they do).
  const total = mainCases.reduce((sum, item) => sum + item.ry * 2, 0) + mainGaps.reduce((sum, gap) => sum + gap, 0);
  const spare = mainCases.length > 1 ? (content - total) / (mainCases.length - 1) : 0;
  let y = mainCases.length === 1 ? contentTop + (content - total) / 2 : contentTop;
  mainCases.forEach((item, index) => {
    item.cy = y + item.ry;
    y += item.ry * 2 + (mainGaps[index] ?? 0) + spare;
  });

  // Second-column cases sit level with the cases they're joined to.
  const placed = new Map(mainCases.map((item) => [item.id, item]));
  const partners = (id: string) =>
    relations
      .flatMap((item) => (item.from === id ? [item.to] : item.to === id ? [item.from] : []))
      .map((other) => placed.get(other)?.cy)
      .filter((value) => value !== undefined);
  const asideWant = asideCases.map((item, index) => {
    const levels = partners(item.id);
    const cy = levels.length ? average(levels) : contentTop + ((index + 0.5) * content) / asideCases.length;
    return { item, want: cy - item.ry, height: item.ry * 2 };
  });
  asideWant.sort((a, b) => a.want - b.want);
  stack(asideWant, contentTop, contentBottom, CASE_GAP).forEach((top, index) => {
    asideWant[index].item.cy = top + asideWant[index].item.ry;
  });
  for (const item of asideCases) placed.set(item.id, item);

  // Each actor stands level with the cases it uses (its arms at their average height).
  const actors: UseCaseLayout["actors"] = [];
  for (const side of ["left", "right"] as const) {
    const x = side === "left" ? PAD + ACTOR_COLUMN / 2 : diagramWidth - PAD - ACTOR_COLUMN / 2;
    const wants = sides[side].map(({ item, lines }, index) => {
      const levels = diagram.cases
        .filter((one) => uses.get(one.id)!.includes(item.id))
        .map((one) => placed.get(one.id)!.cy);
      const level = levels.length ? average(levels) : contentTop + ((index + 0.5) * content) / sides[side].length;
      return { item, lines, want: level - ARMS, height: actorHeight(lines) };
    });
    wants.sort((a, b) => a.want - b.want);
    stack(wants, contentTop, contentBottom, ACTOR_GAP).forEach((top, index) => {
      const { item, lines } = wants[index];
      actors.push({
        id: item.id,
        side,
        x,
        top,
        lines,
        hand: { x: x + (side === "left" ? 18 : -18), y: top + ARMS },
      });
    });
  }

  const links: UseCaseLayout["links"] = [];
  for (const item of diagram.cases) {
    const oval = placed.get(item.id)!;
    for (const actorId of uses.get(item.id)!) {
      const person = actors.find((one) => one.id === actorId)!;
      // To the oval's near end, not towards its middle: a line to a case further down then passes clear of the
      // ovals between.
      const end = { x: oval.cx + (person.hand.x < oval.cx ? -oval.rx : oval.rx), y: oval.cy };
      links.push({ actor: actorId, case: item.id, from: person.hand, to: end });
    }
  }

  const columns = [...placed.values()];
  const linesOn = (side: UseCaseSide) =>
    links.filter((link) => actors.find((one) => one.id === link.actor)?.side === side).length;
  const lines = { left: linesOn("left"), right: linesOn("right") };
  const arrowRelations = relations.map((item) => {
    const from = placed.get(item.from)!;
    const to = placed.get(item.to)!;
    let line: string;
    let end: Point;
    let before: Point;
    let label: UseCaseLayout["relations"][number]["label"];
    const between = columns.some(
      (other) =>
        other.cx === from.cx &&
        other !== from &&
        other !== to &&
        other.cy > Math.min(from.cy, to.cy) &&
        other.cy < Math.max(from.cy, to.cy),
    );
    if (from.cx !== to.cx) {
      // Across the columns: straight, the label above its middle.
      const start = ovalEdge(from, { x: to.cx, y: to.cy });
      end = ovalEdge(to, { x: from.cx, y: from.cy });
      before = start;
      line = `M${start.x} ${start.y}L${end.x} ${end.y}`;
      label = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - 9, anchor: "middle" };
    } else if (!between) {
      // Next to each other in a column: straight down (or up), the label beside it.
      const down = to.cy > from.cy ? 1 : -1;
      const start = { x: from.cx, y: from.cy + down * from.ry };
      end = { x: to.cx, y: to.cy - down * to.ry };
      before = start;
      line = `M${start.x} ${start.y}L${end.x} ${end.y}`;
      label = { x: from.cx + 6, y: (start.y + end.y) / 2, anchor: "start" };
    } else {
      // Further apart in a column: a curve out past the cases between. It goes out on the side with no actor lines to
      // cross (the second column's side, or the side with fewer), only as far as there is room for it and its label,
      // and it leaves and meets the ovals at their shoulders, clear of where actor lines end.
      const inAside = aside.length > 0 && from.cx === asideX;
      // Actor lines on a side that end between the two cases: the ones a curve on that side would cross.
      const crossed = (side: UseCaseSide) =>
        links.filter(
          (link) =>
            actors.find((one) => one.id === link.actor)?.side === side &&
            link.to.y > Math.min(from.cy, to.cy) &&
            link.to.y < Math.max(from.cy, to.cy),
        ).length;
      const outward: 1 | -1 =
        inAside || aside.length
          ? asideLeft
            ? -1
            : 1
          : crossed("left") !== crossed("right")
            ? crossed("left") < crossed("right")
              ? -1
              : 1
            : lines.left < lines.right
              ? -1
              : 1;
      const towardAside = !inAside && aside.length > 0;
      const limit = towardAside ? asideX - outward * rx : outward === 1 ? boxX + boxWidth : boxX;
      const shoulder = (oval: typeof from, toward: typeof from) => ({
        x: oval.cx + outward * oval.rx * Math.cos(0.9),
        y: oval.cy + Math.sign(toward.cy - oval.cy) * oval.ry * Math.sin(0.9),
      });
      const start = shoulder(from, to);
      end = shoulder(to, from);
      const halfLabel = (textWidth("«include»", LABEL_SIZE) + 4) / 2;
      const room = Math.abs(limit - start.x);
      const reach =
        outward * Math.max(10, Math.min(28 + Math.abs(end.y - start.y) * 0.15, 60, (room - halfLabel - 4) / 0.75));
      const first = { x: start.x + reach, y: start.y };
      before = { x: end.x + reach, y: end.y };
      line = `M${start.x} ${start.y}C${first.x} ${first.y} ${before.x} ${before.y} ${end.x} ${end.y}`;
      // On the curve's furthest point, which a cubic with both handles `reach` out is three quarters of the way to.
      label = { x: start.x + 0.75 * reach, y: (start.y + end.y) / 2, anchor: "middle" };
    }
    const angle = Math.atan2(end.y - before.y, end.x - before.x);
    const wing = (turn: number) => ({
      x: end.x - 9 * Math.cos(angle + turn),
      y: end.y - 9 * Math.sin(angle + turn),
    });
    const [a, b] = [wing(0.45), wing(-0.45)];
    return { id: item.id, kind: item.kind, line, head: `M${a.x} ${a.y}L${end.x} ${end.y}L${b.x} ${b.y}`, label };
  });

  const boxHeight = titleHeight + 12 + content + 14;
  return {
    width: diagramWidth,
    height: PAD * 2 + boxHeight,
    box: { x: boxX, y: PAD, width: boxWidth, height: boxHeight, title: titleLines },
    actors,
    cases: [...mainCases, ...asideCases],
    links,
    relations: arrowRelations,
  };
}

/** The printed size of a diagram `height` tall, in CSS pixels: the text width, smaller when it would be too tall. */
export function diagramSize(height: number) {
  const scale = Math.min(1, maxDiagramHeight / height);
  return { width: Math.round(diagramWidth * scale), height: Math.round(height * scale) };
}

/** A drawn diagram's printed `size` at `percent` of it (FigureBlock's scale; unset is all of it). */
export function scaledSize(size: { width: number; height: number }, percent = 100) {
  return {
    width: Math.max(1, Math.round((size.width * percent) / 100)),
    height: Math.max(1, Math.round((size.height * percent) / 100)),
  };
}

// Control characters aren't allowed in XML at all: they'd make the SVG (and its picture for Word) unreadable.
const escapeXml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const n = (value: number) => Math.round(value * 10) / 10;
const point = (value: string) => value.replace(/-?\d+\.?\d*(e-?\d+)?/g, (number) => String(n(Number(number))));

/**
 * A line of text centred on `x`, its middle at `y`. The baseline is placed by
 * hand (not dominant-baseline), which not every SVG reader (Word's) follows.
 */
function textAt(text: string, x: number, y: number, size = FONT_SIZE, attributes = "") {
  return `<text x="${n(x)}" y="${n(y + size * 0.34)}" text-anchor="middle"${attributes}>${escapeXml(text)}</text>`;
}

/** Lines of text centred on `x`, the block's middle at `y`. */
function textLines(lines: string[], x: number, y: number, lineHeight = LINE) {
  const top = y - ((lines.length - 1) * lineHeight) / 2;
  return lines.map((line, index) => textAt(line, x, top + index * lineHeight)).join("");
}

/**
 * The diagram as an SVG document: black on white, Times New Roman like the
 * text. `title` names the box when the diagram has no system name of its own;
 * `percent` is the share of its full size it prints at.
 */
export function drawUseCases(
  diagram: UseCaseDiagram,
  title: string,
  percent = 100,
): { svg: string; width: number; height: number } {
  const layout = layOutUseCases(diagram, title);
  const size = scaledSize(diagramSize(layout.height), percent);
  const stroke = `stroke="#000" stroke-width="1.2" fill="none"`;
  const parts: string[] = [];
  const { box } = layout;
  parts.push(`<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" ${stroke}/>`);
  box.title.forEach((line, index) =>
    parts.push(
      textAt(line, box.x + box.width / 2, box.y + 10 + LINE / 2 + index * LINE, FONT_SIZE, ` font-weight="bold"`),
    ),
  );
  for (const link of layout.links) {
    parts.push(
      `<line x1="${n(link.from.x)}" y1="${n(link.from.y)}" x2="${n(link.to.x)}" y2="${n(link.to.y)}" ${stroke}/>`,
    );
  }
  for (const relation of layout.relations) {
    parts.push(`<path d="${point(relation.line)}" ${stroke} stroke-dasharray="5 3"/>`);
    parts.push(`<path d="${point(relation.head)}" ${stroke}/>`);
  }
  for (const oval of layout.cases) {
    parts.push(
      `<ellipse cx="${n(oval.cx)}" cy="${n(oval.cy)}" rx="${n(oval.rx)}" ry="${n(oval.ry)}" fill="#fff" stroke="#000" stroke-width="1.2"/>`,
    );
    parts.push(textLines(oval.lines, oval.cx, oval.cy));
  }
  for (const relation of layout.relations) {
    const text = relation.kind === "include" ? "«include»" : "«extend»";
    const { x, y, anchor } = relation.label;
    const width = textWidth(text, LABEL_SIZE) + 4;
    const left = anchor === "middle" ? x - width / 2 : anchor === "start" ? x - 2 : x - width + 2;
    parts.push(
      `<rect x="${n(left)}" y="${n(y - 7)}" width="${n(width)}" height="14" fill="#fff"/>`,
      textAt(text, x, y, LABEL_SIZE, ` font-size="${LABEL_SIZE}"`).replace(
        'text-anchor="middle"',
        `text-anchor="${anchor}"`,
      ),
    );
  }
  for (const person of layout.actors) {
    const { x, top } = person;
    parts.push(
      `<circle cx="${n(x)}" cy="${n(top + 8)}" r="8" fill="#fff" stroke="#000" stroke-width="1.2"/>`,
      `<path d="M${n(x)} ${n(top + 16)}V${n(top + 38)}M${n(x - 15)} ${n(top + ARMS)}H${n(x + 15)}M${n(x - 12)} ${n(top + FIGURE_HEIGHT)}L${n(x)} ${n(top + 38)}L${n(x + 12)} ${n(top + FIGURE_HEIGHT)}" ${stroke}/>`,
      textLines(person.lines, x, top + FIGURE_HEIGHT + 4 + (person.lines.length * NAME_LINE) / 2, NAME_LINE),
    );
  }
  const name = box.title.join(" ");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${n(layout.height)}" width="${size.width}" height="${size.height}" ` +
    `font-family="'Times New Roman', Times, serif" font-size="${FONT_SIZE}" role="img" aria-label="Use case diagram of ${escapeXml(name)}">` +
    `<rect width="100%" height="100%" fill="#fff"/>${parts.join("")}</svg>`;
  return { svg, width: size.width, height: size.height };
}

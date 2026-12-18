import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import type { ErModel } from "./agent-diagrams";
import { type ByLine, canvasFont, canvasFontSize, placeOnGrid, starterStyle } from "./canvas";
import type { DiagramActor } from "./use-case";

/*
 * The ER diagram a student starts from on the canvas (components/
 * project-docs/diagram-canvas.tsx), in Chen notation as the approved report
 * draws it: each entity a box with its attributes in ovals around it (the
 * key underlined), and a relationship a diamond between two entities, with
 * 1 and N on its lines. An entity for each actor the use case diagrams name
 * (User and Admin when none), in a row, the fourth under the third; each
 * next to the one before by a relationship for the student to rename.
 *
 * The lines are fastened to the shapes, so they follow one moved, and the
 * 1 and N follow their lines' ends; an oval's underline is grouped with it. Only the type comes from Excalidraw here:
 * the browser turns these into elements with its convertToExcalidrawElements.
 */

/** Most entities the starter places: three in a row, then one under the last. */
export const maxErEntities = 4;
const defaultEntities = ["User", "Admin"];
/** Every entity's attributes to start, the key first. */
export const erAttributes = ["id", "name", "email"];
/** The relationship's name until the student gives its own. */
export const erRelationship = "Has";

const ENTITY = { width: 120, height: 50 };
const DIAMOND = { width: 110, height: 60 };
/** From one entity's middle to the next one's, across and down. */
const ACROSS = 340;
const DOWN = 250;
/** From an entity's middle to its attributes' middles. */
const REACH = 105;
/**
 * Tall enough for its name: Excalidraw grows an ellipse whose label doesn't fit inside (height / 2 · √2, less 5 each
 * side), downward, leaving the lines fastened to it ending inside. A line of text is canvasFontSize · 1.25 tall.
 */
const OVAL_HEIGHT = Math.round(((Math.ceil(canvasFontSize * 1.25) + 10) / Math.SQRT2) * 2);
/** About the width of a character of Liberation Sans at canvasFontSize (it's measured again on the canvas). */
const CHARACTER = canvasFontSize * 0.55;
const CARDINALITY_SIZE = 14;
/** From an oval's middle down to its key's underline: clear of the text's descenders and underscores. */
const UNDERLINE_BELOW = canvasFontSize * 0.7;

type Point = { x: number; y: number };
const round = (value: number) => Math.round(value * 10) / 10;

/** A line from `from` to `to` (absolute), as Excalidraw keeps one: a start and points relative to it. */
function path(from: Point, to: Point) {
  return {
    x: round(from.x),
    y: round(from.y),
    points: [[0, 0] as const, [round(to.x - from.x), round(to.y - from.y)] as const],
  };
}

const label = (text: string) => ({
  text,
  fontSize: canvasFontSize,
  fontFamily: canvasFont,
  strokeColor: starterStyle.strokeColor,
});

/** A plain line fastened at both ends (an arrow with no heads, so it stays fastened), named if text follows it. */
const joint = (from: Point, to: Point, start: string, end: string, line?: string): ExcalidrawElementSkeleton => ({
  ...starterStyle,
  ...(line ? { customData: { line } } : {}),
  type: "arrow",
  ...path(from, to),
  startArrowhead: null,
  endArrowhead: null,
  start: { id: start },
  end: { id: end },
});

/**
 * An ER diagram to start from: an entity for each of `actors` with its
 * attributes, each joined to the next by a relationship, 1 to N.
 */
export function canvasOfEntities(actors: DiagramActor[]): ExcalidrawElementSkeleton[] {
  const named = actors.map((actor) => actor.name.trim()).filter(Boolean);
  const names = (named.length > 0 ? named : defaultEntities).slice(0, maxErEntities);
  // Three across, the fourth under the third (the way the approved report's turns down).
  const middles: Point[] = names.map((_, index) =>
    index < 3 ? { x: index * ACROSS, y: 0 } : { x: 2 * ACROSS, y: DOWN },
  );
  const shapes: ExcalidrawElementSkeleton[] = [];

  names.forEach((name, index) => {
    const middle = middles[index];
    const id = `entity-${index}`;
    shapes.push({
      ...starterStyle,
      type: "rectangle",
      id,
      x: middle.x - ENTITY.width / 2,
      y: middle.y - ENTITY.height / 2,
      width: ENTITY.width,
      height: ENTITY.height,
      backgroundColor: "#ffffff",
      label: label(name),
    });

    // The attributes fan out on the side away from the relationship coming down to it: above, or for an entity
    // reached from above, below.
    const below = index === 3;
    erAttributes.forEach((attribute, place) => {
      const angle = ((below ? 1 : -1) * (145 - place * 55) * Math.PI) / 180;
      const centre = { x: middle.x + REACH * Math.cos(angle), y: middle.y + REACH * Math.sin(angle) };
      const width = Math.max(64, Math.ceil(attribute.length * CHARACTER) + 40);
      const oval = `${id}-attribute-${place}`;
      const key = place === 0;
      const groupIds = key ? [`${oval}-group`] : [];
      shapes.push({
        ...starterStyle,
        type: "ellipse",
        id: oval,
        groupIds,
        x: round(centre.x - width / 2),
        y: round(centre.y - OVAL_HEIGHT / 2),
        width,
        height: OVAL_HEIGHT,
        backgroundColor: "#ffffff",
        label: label(attribute),
      });
      // The key is underlined; Excalidraw's text can't be, so it's a line under it, grouped with the oval.
      if (key) {
        const half = (attribute.length * CHARACTER) / 2 + 1;
        const y = centre.y + UNDERLINE_BELOW;
        shapes.push({
          ...starterStyle,
          type: "line",
          groupIds,
          ...path({ x: centre.x - half, y }, { x: centre.x + half, y }),
        });
      }
      // The line runs from the box's outline to the oval's, toward each other's middles.
      const d = { x: centre.x - middle.x, y: centre.y - middle.y };
      const onBox = Math.min(ENTITY.width / 2 / Math.abs(d.x || 1e-9), ENTITY.height / 2 / Math.abs(d.y || 1e-9));
      const onOval = 1 / Math.hypot(d.x / (width / 2), d.y / (OVAL_HEIGHT / 2));
      shapes.push(
        joint(
          { x: middle.x + d.x * onBox, y: middle.y + d.y * onBox },
          { x: centre.x - d.x * onOval, y: centre.y - d.y * onOval },
          id,
          oval,
        ),
      );
    });
  });

  // A relationship between each entity and the next: a diamond halfway, a line to each, 1 at the first, N at the next.
  names.slice(1).forEach((_, index) => {
    const [from, to] = [middles[index], middles[index + 1]];
    const across = from.y === to.y;
    const centre = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const id = `relationship-${index}`;
    shapes.push({
      ...starterStyle,
      type: "diamond",
      id,
      x: centre.x - DIAMOND.width / 2,
      y: centre.y - DIAMOND.height / 2,
      width: DIAMOND.width,
      height: DIAMOND.height,
      backgroundColor: "#ffffff",
      label: label(erRelationship),
    });
    const edge = (middle: Point, toward: number): Point =>
      across
        ? { x: middle.x + (toward * ENTITY.width) / 2, y: middle.y }
        : { x: middle.x, y: middle.y + (toward * ENTITY.height) / 2 };
    const tip = (toward: number): Point =>
      across
        ? { x: centre.x + (toward * DIAMOND.width) / 2, y: centre.y }
        : { x: centre.x, y: centre.y + (toward * DIAMOND.height) / 2 };
    const start = edge(from, 1);
    const end = edge(to, -1);
    const [one, many] = [`${id}-one`, `${id}-many`];
    shapes.push(joint(start, tip(-1), `entity-${index}`, id, one), joint(tip(1), end, id, `entity-${index + 1}`, many));
    // The cardinalities sit just off the line, by each entity, and follow that end of it (followed, run by the canvas).
    const near = (point: Point, toward: number): Point =>
      across ? { x: point.x + toward * 14 - 4, y: point.y - 22 } : { x: point.x + 8, y: point.y + toward * 8 - 8 };
    for (const [text, point, byLine] of [
      ["1", near(start, 1), { line: one, end: "start", at: [round(start.x), round(start.y)] }],
      ["N", near(end, -1), { line: many, end: "end", at: [round(end.x), round(end.y)] }],
    ] as const satisfies [string, Point, ByLine][]) {
      shapes.push({
        type: "text",
        id: `${byLine.line}-text`,
        customData: { byLine },
        x: round(point.x),
        y: round(point.y),
        text,
        fontSize: CARDINALITY_SIZE,
        fontFamily: canvasFont,
        strokeColor: starterStyle.strokeColor,
      });
    }
  });
  return shapes;
}

/* An ER diagram the student's agent wrote (agent-diagrams.ts), laid out. */

/** From one entity's middle to the next one's on the grid, across and down: room for the attributes around each. */
const GRID_ACROSS = 420;
const GRID_DOWN = 320;
/** Room kept between an attribute's oval and what's around it. */
const CLEARANCE = 8;

type Rect = { x: number; y: number; width: number; height: number };
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width + CLEARANCE &&
  b.x < a.x + a.width + CLEARANCE &&
  a.y < b.y + b.height + CLEARANCE &&
  b.y < a.y + a.height + CLEARANCE;

/** How far from a shape's middle its outline is, toward `angle`: a box's, a diamond's or an oval's. */
function reach(shape: "box" | "diamond" | "oval", width: number, height: number, angle: number) {
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const [a, b] = [width / 2, height / 2];
  if (shape === "box") return Math.min(a / (cos || 1e-9), b / (sin || 1e-9));
  if (shape === "diamond") return 1 / (cos / a + sin / b);
  return 1 / Math.hypot(cos / a, sin / b);
}

const toward = (from: Point, angle: number, distance: number): Point => ({
  x: from.x + distance * Math.cos(angle),
  y: from.y + distance * Math.sin(angle),
});

/** The angle that's furthest from all of `taken`, of 16 around; ties go to the one nearest the top. */
function freeAngle(taken: number[]) {
  const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let best = -Math.PI / 2;
  let bestGap = -1;
  for (let step = 0; step < 16; step++) {
    // From the top, round by the right.
    const angle = -Math.PI / 2 + (step * Math.PI) / 8;
    const nearest = taken.length ? Math.min(...taken.map((each) => gap(angle, each))) : Math.PI;
    if (nearest > bestGap + 1e-6) [best, bestGap] = [angle, nearest];
  }
  return best;
}

/**
 * An ER diagram in Chen notation from the agent's entities and relationships:
 * the entities on a grid, those related next to each other; each
 * relationship a diamond halfway between its two, with its cardinalities by
 * the entities; each entity's attributes in ovals around it, away from its
 * relationships' lines, the key underlined.
 */
export function canvasOfErModel(model: ErModel): ExcalidrawElementSkeleton[] {
  const { entities } = model;
  const index = new Map(entities.map((entity, place) => [entity.name, place]));
  const relationships = model.relationships.filter(
    (each) => index.has(each.from) && index.has(each.to) && each.from !== each.to,
  );
  const edges = relationships.map((each) => [index.get(each.from)!, index.get(each.to)!] as const);
  const cells = placeOnGrid(entities.length, edges, entities.length <= 6 ? 2 : 3);
  const middles: Point[] = cells.map((cell) => ({ x: cell.column * GRID_ACROSS, y: cell.row * GRID_DOWN }));
  const shapes: ExcalidrawElementSkeleton[] = [];
  const occupied: Rect[] = middles.map((middle) => ({
    x: middle.x - ENTITY.width / 2,
    y: middle.y - ENTITY.height / 2,
    ...ENTITY,
  }));
  /** The directions each entity's lines leave it in, kept clear of its attributes. */
  const lineAngles: number[][] = entities.map(() => []);

  entities.forEach((entity, place) => {
    const middle = middles[place];
    shapes.push({
      ...starterStyle,
      type: "rectangle",
      id: `entity-${place}`,
      x: middle.x - ENTITY.width / 2,
      y: middle.y - ENTITY.height / 2,
      width: ENTITY.width,
      height: ENTITY.height,
      backgroundColor: "#ffffff",
      label: label(entity.name),
    });
  });

  // Two relationships between the same entities sit side by side, not on top of each other.
  const between = new Map<string, number>();
  relationships.forEach((relationship, number) => {
    const [a, b] = [index.get(relationship.from)!, index.get(relationship.to)!];
    const pair = [a, b].sort().join("-");
    const nth = between.get(pair) ?? 0;
    between.set(pair, nth + 1);
    const [from, to] = [middles[a], middles[b]];
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const side = nth === 0 ? 0 : (nth % 2 === 1 ? 1 : -1) * Math.ceil(nth / 2) * 80;
    const centre = {
      x: (from.x + to.x) / 2 - Math.sin(angle) * side,
      y: (from.y + to.y) / 2 + Math.cos(angle) * side,
    };
    const width = Math.max(DIAMOND.width, Math.ceil(relationship.name.length * CHARACTER) + 56);
    const id = `relationship-${number}`;
    shapes.push({
      ...starterStyle,
      type: "diamond",
      id,
      x: round(centre.x - width / 2),
      y: round(centre.y - DIAMOND.height / 2),
      width,
      height: DIAMOND.height,
      backgroundColor: "#ffffff",
      label: label(relationship.name),
    });
    occupied.push({ x: centre.x - width / 2, y: centre.y - DIAMOND.height / 2, width, height: DIAMOND.height });

    const [one, many] = [`${id}-from`, `${id}-to`];
    for (const [entity, end, name, card] of [
      [a, "start", one, relationship.fromCard],
      [b, "end", many, relationship.toCard],
    ] as const) {
      const middle = middles[entity];
      const out = Math.atan2(centre.y - middle.y, centre.x - middle.x);
      lineAngles[entity].push(out);
      const onEntity = toward(middle, out, reach("box", ENTITY.width, ENTITY.height, out));
      const onDiamond = toward(centre, out + Math.PI, reach("diamond", width, DIAMOND.height, out));
      shapes.push(
        end === "start"
          ? joint(onEntity, onDiamond, `entity-${entity}`, id, name)
          : joint(onDiamond, onEntity, id, `entity-${entity}`, name),
      );
      // The cardinality just off the line by the entity, and following that end of it.
      const along = toward(onEntity, out, 22);
      const off = toward(along, out - Math.PI / 2, 12);
      const byLine: ByLine = { line: name, end, at: [round(onEntity.x), round(onEntity.y)] };
      shapes.push({
        type: "text",
        id: `${name}-text`,
        customData: { byLine },
        x: round(off.x - 4),
        y: round(off.y - 9),
        text: card,
        fontSize: CARDINALITY_SIZE,
        fontFamily: canvasFont,
        strokeColor: starterStyle.strokeColor,
      });
    }
  });

  entities.forEach((entity, place) => {
    const middle = middles[place];
    const taken = [...lineAngles[place]];
    entity.attributes.forEach((attribute, number) => {
      const angle = freeAngle(taken);
      taken.push(angle);
      const width = Math.max(64, Math.ceil(attribute.name.length * CHARACTER) + 40);
      // Out from the box far enough to clear it, and further while it would run into something already there.
      let distance = reach("box", ENTITY.width, ENTITY.height, angle) + reach("oval", width, OVAL_HEIGHT, angle) + 22;
      const rect = (at: number) => {
        const centre = toward(middle, angle, at);
        return { x: centre.x - width / 2, y: centre.y - OVAL_HEIGHT / 2, width, height: OVAL_HEIGHT };
      };
      for (let tries = 0; tries < 20 && occupied.some((each) => overlaps(each, rect(distance))); tries++)
        distance += 12;
      occupied.push(rect(distance));
      const centre = toward(middle, angle, distance);
      const oval = `entity-${place}-attribute-${number}`;
      const groupIds = attribute.key ? [`${oval}-group`] : [];
      shapes.push({
        ...starterStyle,
        type: "ellipse",
        id: oval,
        groupIds,
        x: round(centre.x - width / 2),
        y: round(centre.y - OVAL_HEIGHT / 2),
        width,
        height: OVAL_HEIGHT,
        backgroundColor: "#ffffff",
        label: label(attribute.name),
      });
      if (attribute.key) {
        const half = (attribute.name.length * CHARACTER) / 2 + 1;
        const y = centre.y + UNDERLINE_BELOW;
        shapes.push({
          ...starterStyle,
          type: "line",
          groupIds,
          ...path({ x: centre.x - half, y }, { x: centre.x + half, y }),
        });
      }
      shapes.push(
        joint(
          toward(middle, angle, reach("box", ENTITY.width, ENTITY.height, angle)),
          toward(centre, angle + Math.PI, reach("oval", width, OVAL_HEIGHT, angle)),
          `entity-${place}`,
          oval,
        ),
      );
    });
  });
  return shapes;
}

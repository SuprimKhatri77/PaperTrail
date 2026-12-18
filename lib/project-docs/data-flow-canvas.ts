import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, canvasScale, starterStyle } from "./canvas";
import { diagramWidth } from "./use-case";

/*
 * The data flow diagram a student starts from on the canvas (components/
 * project-docs/diagram-canvas.tsx): a context diagram (level 0), the usual
 * first DFD in a report. The system is one process, a circle numbered 0; the
 * people and systems it deals with are boxes around it (external entities),
 * each with a flow in and a flow out. The flows are fastened to both ends, so
 * they follow a box or the circle moved. From there the student names the
 * flows for what really passes, and adds a level 1 diagram's processes and
 * data stores as they need.
 *
 * Only the type comes from Excalidraw here: the browser turns these into
 * elements with its convertToExcalidrawElements.
 */

/** Most boxes the starter places: three each side. */
export const maxDataFlowEntities = 6;
/** Boxes when the document names no one yet. */
const defaultEntities = ["User", "Admin"];

const LABEL_FONT_SIZE = 12;
/** The drawing's width on the canvas: the text width, canvasScale bigger, as a use case starter is. */
const WIDTH = Math.round(diagramWidth * canvasScale);
const ENTITY = { width: 120, height: 60 };
/** The process circle's radius, and the distance between one box's middle and the next. */
const RADIUS = 80;
const ROW = 120;
/** How far the flow in and the flow out sit either side of the line from a box to the circle. */
const GAP = 16;

const style = starterStyle;

type Point = { x: number; y: number };
const round = (value: number) => Math.round(value * 10) / 10;

/** An arrow from `from` to `to` (absolute), as Excalidraw keeps one: a start and points relative to it. */
function path(from: Point, to: Point) {
  return {
    x: round(from.x),
    y: round(from.y),
    points: [[0, 0] as const, [round(to.x - from.x), round(to.y - from.y)] as const],
  };
}

const label = (text: string, fontSize = canvasFontSize) => ({
  text,
  fontSize,
  fontFamily: canvasFont,
  strokeColor: style.strokeColor,
});

/** What flows between an entity and the system: into it, and back out. */
export type EntityFlows = { in: string[]; out: string[] };

/**
 * A context diagram for the system `title`, with a box for each of `entities`
 * (the actors the document's use case diagrams name, say), alternately left
 * and right of it, and a flow in and a flow out for each, named by `flows`
 * (the entity's, by its place: several names go one under the other) or
 * Request and Response.
 */
export function canvasOfDataFlow(
  title: string,
  entities: string[],
  flows: EntityFlows[] = [],
): ExcalidrawElementSkeleton[] {
  const named = entities.flatMap((name, index) => (name.trim() ? [{ name: name.trim(), flows: flows[index] }] : []));
  const placed = (named.length > 0 ? named : defaultEntities.map((name) => ({ name, flows: undefined }))).slice(
    0,
    maxDataFlowEntities,
  );
  const sides = [placed.filter((_, index) => index % 2 === 0), placed.filter((_, index) => index % 2 === 1)];
  const tallest = Math.max(...sides.map((side) => side.length));
  // Names a few lines tall keep the flows (and the boxes) further apart, so they don't run into each other.
  const lines = Math.max(1, ...placed.flatMap((each) => [each.flows?.in.length ?? 0, each.flows?.out.length ?? 0]));
  const gap = Math.max(GAP, Math.ceil((lines * LABEL_FONT_SIZE * 1.25) / 2) + 6);
  const row = Math.max(ROW, gap * 4 + 24);
  const centre = { x: WIDTH / 2, y: Math.max(RADIUS, ((tallest - 1) * row) / 2 + ENTITY.height / 2) };

  const shapes: ExcalidrawElementSkeleton[] = [
    {
      ...style,
      type: "ellipse",
      id: "process",
      x: centre.x - RADIUS,
      y: centre.y - RADIUS,
      width: RADIUS * 2,
      height: RADIUS * 2,
      backgroundColor: "#ffffff",
      label: label(`0\n${title.trim() || "System"}`),
    },
  ];

  sides.forEach((side, column) => {
    const left = column === 0;
    side.forEach(({ name, flows: named }, place) => {
      const id = `entity-${column}-${place}`;
      const middle = centre.y + (place - (side.length - 1) / 2) * row;
      const x = left ? 0 : WIDTH - ENTITY.width;
      shapes.push({
        ...style,
        type: "rectangle",
        id,
        x,
        y: middle - ENTITY.height / 2,
        width: ENTITY.width,
        height: ENTITY.height,
        backgroundColor: "#ffffff",
        label: label(name),
      });

      // The two flows leave the box's side facing the circle, one above its middle and one below, and meet the circle
      // either side of the line from there to its middle: each end on its shape's outline.
      const edge = { x: left ? x + ENTITY.width : x, y: middle };
      const angle = Math.atan2(edge.y - centre.y, edge.x - centre.x);
      const flow = (offset: number) => {
        // Above the middle on the box is the same side of the line at the circle: left of it, the angle turns back.
        const turn = (left ? -offset : offset) / RADIUS;
        return {
          box: { x: edge.x, y: edge.y + offset },
          circle: {
            x: centre.x + RADIUS * Math.cos(angle + turn),
            y: centre.y + RADIUS * Math.sin(angle + turn),
          },
        };
      };
      const inward = flow(-gap);
      const outward = flow(gap);
      shapes.push(
        {
          ...style,
          type: "arrow",
          ...path(inward.box, inward.circle),
          endArrowhead: "arrow",
          start: { id },
          end: { id: "process" },
          label: label(named?.in.join("\n") || "Request", LABEL_FONT_SIZE),
        },
        {
          ...style,
          type: "arrow",
          ...path(outward.circle, outward.box),
          endArrowhead: "arrow",
          start: { id: "process" },
          end: { id },
          label: label(named?.out.join("\n") || "Response", LABEL_FONT_SIZE),
        },
      );
    });
  });
  return shapes;
}

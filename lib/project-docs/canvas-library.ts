import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, starterStyle } from "./canvas";
import { classBox } from "./class-canvas";

/*
 * The canvas's own shape library (components/project-docs/diagram-canvas.tsx): the shapes a report's diagrams
 * are drawn with, in the starters' style (thin black lines, square corners, the canvas font), always in the
 * canvas's Library panel and never downloaded. A shape of several parts (an actor, a data store) is grouped, to
 * move as one. Only the type comes from Excalidraw here: the browser turns these into elements with its
 * convertToExcalidrawElements.
 */

type Shapes = ExcalidrawElementSkeleton[];
type Point = { x: number; y: number };

/** A shape in the library, under the diagram it's for. */
export type LibraryShape = { diagram: string; name: string; shapes: Shapes };

const style = starterStyle;
/** Text on a line (a flow's or a message's name): smaller than a shape's. */
const LINE_TEXT = 12;

const label = (text: string, extra: object = {}) => ({
  text,
  fontSize: canvasFontSize,
  fontFamily: canvasFont,
  strokeColor: style.strokeColor,
  ...extra,
});

/** A line through `points`, as Excalidraw keeps one: a start and points relative to it. */
function path(...points: Point[]) {
  const [start] = points;
  return { x: start.x, y: start.y, points: points.map((point) => [point.x - start.x, point.y - start.y] as const) };
}

/** Text on its own, centred on `x` (Excalidraw moves centred text to its middle once measured). */
const text = (value: string, x: number, y: number, extra: Partial<{ groupIds: string[]; fontSize: number }> = {}) =>
  ({
    type: "text",
    text: value,
    x,
    y,
    fontSize: extra.fontSize ?? canvasFontSize,
    fontFamily: canvasFont,
    strokeColor: style.strokeColor,
    textAlign: "center",
    ...(extra.groupIds ? { groupIds: extra.groupIds } : {}),
  }) satisfies ExcalidrawElementSkeleton;

/** A white box, ellipse or diamond with its name in the middle. */
const shape = (
  type: "rectangle" | "ellipse" | "diamond",
  width: number,
  height: number,
  name?: string,
  extra: Partial<ExcalidrawElementSkeleton> & object = {},
): ExcalidrawElementSkeleton =>
  ({
    ...style,
    type,
    x: 0,
    y: 0,
    width,
    height,
    backgroundColor: "#ffffff",
    ...(name ? { label: label(name) } : {}),
    ...extra,
  }) as ExcalidrawElementSkeleton;

/** A line (or an arrow) from left to right, `length` long, with its name on it. */
const arrow = (
  length: number,
  options: Partial<{ name: string; dashed: boolean; end: string | null; start: string | null }> = {},
): ExcalidrawElementSkeleton =>
  ({
    ...style,
    type: "arrow",
    ...path({ x: 0, y: 0 }, { x: length, y: 0 }),
    startArrowhead: options.start ?? null,
    endArrowhead: options.end === undefined ? "arrow" : options.end,
    ...(options.dashed ? { strokeStyle: "dashed" } : {}),
    ...(options.name ? { label: label(options.name, { fontSize: LINE_TEXT }) } : {}),
  }) as ExcalidrawElementSkeleton;

/** Two of a shape, one inside the other (a weak entity, a multivalued attribute), grouped. */
function double(type: "rectangle" | "ellipse" | "diamond", width: number, height: number, name: string): Shapes {
  const groupIds = ["double"];
  const gap = type === "diamond" ? 8 : 5;
  return [
    shape(type, width, height, undefined, { groupIds }),
    shape(type, width - gap * 2, height - gap * 2, name, {
      groupIds,
      x: gap,
      y: gap,
      backgroundColor: "transparent",
    }),
  ];
}

/** A use case diagram's actor: a stick figure with its name under it. */
function actor(): Shapes {
  const groupIds = ["actor"];
  const line = (...points: Point[]) => ({ ...style, type: "line", groupIds, ...path(...points) }) as const;
  return [
    shape("ellipse", 20, 20, undefined, { groupIds, x: 10 }),
    line({ x: 20, y: 20 }, { x: 20, y: 52 }),
    line({ x: 0, y: 30 }, { x: 40, y: 30 }),
    line({ x: 4, y: 76 }, { x: 20, y: 52 }, { x: 36, y: 76 }),
    text("Actor", 20, 82, { groupIds }),
  ];
}

/** An ER diagram's key attribute: its name underlined (a line under it, grouped: canvas text can't be). */
function keyAttribute(): Shapes {
  const groupIds = ["key"];
  const [width, height] = [110, 44];
  const half = 9;
  const y = height / 2 + canvasFontSize * 0.7;
  return [
    shape("ellipse", width, height, "id", { groupIds }),
    { ...style, type: "line", groupIds, ...path({ x: width / 2 - half, y }, { x: width / 2 + half, y }) },
  ];
}

/** A data flow diagram's data store: open at the right, its number in a cell at the left. */
function dataStore(): Shapes {
  const groupIds = ["store"];
  const [width, height, cell] = [190, 44, 40];
  const line = (...points: Point[]) => ({ ...style, type: "line", groupIds, ...path(...points) }) as const;
  const middle = height / 2 - (canvasFontSize * 1.25) / 2;
  return [
    line({ x: width, y: 0 }, { x: 0, y: 0 }, { x: 0, y: height }, { x: width, y: height }),
    line({ x: cell, y: 0 }, { x: cell, y: height }),
    text("D1", cell / 2, middle, { groupIds }),
    text("Data store", cell + (width - cell) / 2, middle, { groupIds }),
  ];
}

/** A flowchart's input or output: a slanted box with its text in the middle. */
function inputOutput(): Shapes {
  const groupIds = ["io"];
  const [width, height, slant] = [170, 60, 22];
  return [
    {
      ...style,
      type: "line",
      groupIds,
      backgroundColor: "#ffffff",
      ...path(
        { x: slant, y: 0 },
        { x: width, y: 0 },
        { x: width - slant, y: height },
        { x: 0, y: height },
        { x: slant, y: 0 },
      ),
    },
    text("Input / Output", width / 2, height / 2 - (canvasFontSize * 1.25) / 2, { groupIds }),
  ];
}

/** UML's start of an activity or a state diagram: a filled dot. */
const startNode = (): Shapes => [shape("ellipse", 26, 26, undefined, { backgroundColor: "#000000" })];

/** UML's end: a dot in a ring, grouped. */
function endNode(): Shapes {
  const groupIds = ["end"];
  return [
    shape("ellipse", 30, 30, undefined, { groupIds }),
    shape("ellipse", 18, 18, undefined, { groupIds, x: 6, y: 6, backgroundColor: "#000000" }),
  ];
}

/** A sequence diagram's lifeline: the object's box, a dashed line down from it, grouped. */
function lifeline(): Shapes {
  const groupIds = ["lifeline"];
  const width = 130;
  return [
    shape("rectangle", width, 44, ":Object", { groupIds }),
    {
      ...style,
      type: "line",
      groupIds,
      strokeStyle: "dashed",
      ...path({ x: width / 2, y: 44 }, { x: width / 2, y: 300 }),
    },
  ];
}

/** A database: a cylinder with its name in it, grouped. */
function database(): Shapes {
  const groupIds = ["database"];
  const [width, rim, height] = [110, 26, 110];
  const line = (...points: Point[]) => ({ ...style, type: "line", groupIds, ...path(...points) }) as const;
  const bottom = height - rim / 2;
  return [
    shape("ellipse", width, rim, undefined, { groupIds }),
    line({ x: 0, y: rim / 2 }, { x: 0, y: bottom }),
    line({ x: width, y: rim / 2 }, { x: width, y: bottom }),
    // The front half of the bottom rim: a curve through its lowest point.
    {
      ...line({ x: 0, y: bottom }, { x: width / 2, y: height }, { x: width, y: bottom }),
      roundness: { type: 2 },
    },
    text("Database", width / 2, (rim + height) / 2 - (canvasFontSize * 1.25) / 2, { groupIds }),
  ];
}

/** The library, in the order the panel shows it: each diagram's shapes together. */
export function libraryShapes(): LibraryShape[] {
  const of = (diagram: string, items: [name: string, shapes: Shapes][]) =>
    items.map(([name, shapes]) => ({ diagram, name, shapes }));
  return [
    ...of("Use case", [
      ["Actor", actor()],
      ["Use case", [shape("ellipse", 160, 60, "Use case")]],
      [
        "System boundary",
        [shape("rectangle", 240, 280, undefined, { label: label("System", { verticalAlign: "top" }) })],
      ],
      ["Association", [arrow(140, { end: null })]],
      ["Include", [arrow(160, { name: "«include»", dashed: true })]],
      ["Extend", [arrow(160, { name: "«extend»", dashed: true })]],
      ["Generalization", [arrow(140, { end: "triangle_outline" })]],
    ]),
    ...of("ER", [
      ["Entity", [shape("rectangle", 120, 50, "Entity")]],
      ["Weak entity", double("rectangle", 130, 60, "Weak entity")],
      ["Attribute", [shape("ellipse", 110, 44, "attribute")]],
      ["Key attribute", keyAttribute()],
      ["Multivalued attribute", double("ellipse", 130, 54, "values")],
      ["Derived attribute", [shape("ellipse", 110, 44, "age", { strokeStyle: "dashed" })]],
      ["Relationship", [shape("diamond", 120, 64, "Has")]],
      ["Identifying relationship", double("diamond", 140, 80, "Has")],
      ["Cardinality 1", [text("1", 0, 0)]],
      ["Cardinality N", [text("N", 0, 0)]],
    ]),
    ...of("Data flow", [
      ["Process", [shape("ellipse", 130, 130, "1.0\nProcess")]],
      ["External entity", [shape("rectangle", 130, 60, "Entity")]],
      ["Data store", dataStore()],
      ["Data flow", [arrow(160, { name: "data" })]],
    ]),
    ...of("Flowchart", [
      ["Start / End", [shape("ellipse", 140, 54, "Start")]],
      ["Process", [shape("rectangle", 150, 60, "Process")]],
      ["Decision", [shape("diamond", 150, 90, "Condition?")]],
      ["Input / Output", inputOutput()],
      ["Connector", [shape("ellipse", 34, 34, "A")]],
      ["Flow", [arrow(100)]],
    ]),
    ...of("Class", [
      ["Class", classBox("ClassName", [["- id: int", "- name: String"], ["+ operation()"]])],
      ["Association", [arrow(160, { end: null })]],
      ["Inheritance", [arrow(160, { end: "triangle_outline" })]],
      ["Aggregation", [arrow(160, { end: null, start: "diamond_outline" })]],
      ["Composition", [arrow(160, { end: null, start: "diamond" })]],
      ["Dependency", [arrow(160, { dashed: true })]],
    ]),
    ...of("Activity and state", [
      ["Start", startNode()],
      ["End", endNode()],
      ["Action or state", [shape("rectangle", 150, 50, "Action", { roundness: { type: 3 } })]],
      ["Decision", [shape("diamond", 60, 44)]],
      ["Fork / join bar", [shape("rectangle", 180, 7, undefined, { backgroundColor: "#000000" })]],
    ]),
    ...of("Sequence", [
      ["Lifeline", lifeline()],
      ["Activation", [shape("rectangle", 12, 90)]],
      ["Message", [arrow(200, { name: "message()" })]],
      ["Return", [arrow(200, { name: "return", dashed: true })]],
    ]),
    ...of("Architecture", [
      ["Database", database()],
      ["Server or service", [shape("rectangle", 160, 70, "Server")]],
      ["Client", [shape("rectangle", 140, 60, "Web browser", { roundness: { type: 3 } })]],
      ["Request", [arrow(160, { name: "HTTPS", start: "arrow" })]],
    ]),
  ];
}

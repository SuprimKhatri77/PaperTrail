import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, starterStyle } from "./canvas";
import { methodName } from "./class-canvas";
import type { DiagramActor } from "./use-case";

/*
 * The UML diagrams a student starts from on the canvas (components/
 * project-docs/diagram-canvas.tsx) for an object-oriented analysis and
 * design: a sequence, an activity and a state diagram for the behaviour, a
 * component and a deployment diagram for how it's built and where it runs.
 * Each is the usual first draft in a report, in plain UML, and takes what
 * the document already says where that fits: the sequence and activity
 * diagrams follow its use case diagrams' main actor (the first one that
 * isn't an administrator) and their use cases, the component diagram has an
 * interface for each actor. The student renames and adds the rest on the
 * canvas.
 *
 * Lines between shapes are fastened to them where they'd follow a shape
 * moved; a sequence diagram's messages aren't (they run between lifelines,
 * which are lines). Only the type comes from Excalidraw here: the browser
 * turns these into elements with its convertToExcalidrawElements.
 */

type Point = { x: number; y: number };
type Shapes = ExcalidrawElementSkeleton[];

const style = starterStyle;
/** Text on a line (a message, an event, a guard): smaller than a shape's. */
const LINE_TEXT = 12;
/** About the widest a character of Liberation Sans at canvasFontSize is, on average (the canvas measures it again). */
const CHARACTER = canvasFontSize * 0.6;
const LINE_HEIGHT = canvasFontSize * 1.15;
/** Room around a shape's text. */
const PADDING = 24;

const round = (value: number) => Math.round(value * 10) / 10;

/** A line through `points` (absolute), as Excalidraw keeps one: a start and points relative to it. */
function path(...points: Point[]) {
  const [first] = points;
  return {
    x: round(first.x),
    y: round(first.y),
    points: points.map((point) => [round(point.x - first.x), round(point.y - first.y)] as [number, number]),
  };
}

const label = (text: string, fontSize = canvasFontSize) => ({
  text,
  fontSize,
  fontFamily: canvasFont,
  strokeColor: style.strokeColor,
});

/** Wide enough for the longest of `text`'s lines, and at least `min`. */
const widthFor = (text: string, min: number) =>
  Math.max(min, Math.ceil(Math.max(...text.split("\n").map((line) => line.length)) * CHARACTER) + PADDING);
const heightFor = (text: string, min: number) => Math.max(min, Math.ceil(text.split("\n").length * LINE_HEIGHT) + 20);

/** Text on its own, centred on `x` (the canvas moves centred text to its middle once measured). */
const note = (text: string, x: number, y: number, fontSize = LINE_TEXT): ExcalidrawElementSkeleton => ({
  type: "text",
  text,
  x: round(x),
  y: round(y),
  fontSize,
  fontFamily: canvasFont,
  strokeColor: style.strokeColor,
  textAlign: "center",
});

type Box = { id: string; x: number; y: number; width: number; height: number };
const middle = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const top = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y });
const bottom = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height });
const left = (box: Box): Point => ({ x: box.x, y: box.y + box.height / 2 });
const right = (box: Box): Point => ({ x: box.x + box.width, y: box.y + box.height / 2 });

/** A white box with its text in the middle; `rounded` for an action or a state. */
function boxShape(
  box: Box,
  text: string,
  extra: Partial<{ rounded: boolean; groupIds: string[]; verticalAlign: "top" }> = {},
): ExcalidrawElementSkeleton {
  return {
    ...style,
    type: "rectangle",
    id: box.id,
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    backgroundColor: "#ffffff",
    ...(extra.rounded ? { roundness: { type: 3 } } : {}),
    ...(extra.groupIds ? { groupIds: extra.groupIds } : {}),
    label: { ...label(text), ...(extra.verticalAlign ? { verticalAlign: extra.verticalAlign } : {}) },
  };
}

/** An arrow from `from` to `to` through `via`, fastened to the shapes `start` and `end` when given. */
function arrow(
  points: Point[],
  options: Partial<{ start: string; end: string; dashed: boolean; head: boolean }> = {},
): ExcalidrawElementSkeleton {
  return {
    ...style,
    type: "arrow",
    ...path(...points),
    ...(options.dashed ? { strokeStyle: "dashed" } : {}),
    startArrowhead: null,
    endArrowhead: options.head === false ? null : "arrow",
    ...(options.start ? { start: { id: options.start } } : {}),
    ...(options.end ? { end: { id: options.end } } : {}),
  };
}

/** UML's start (a filled dot) and end (a dot in a ring, grouped) of an activity or a state diagram. */
const START = 26;
const END = 30;
function startNode(id: string, centre: Point): ExcalidrawElementSkeleton {
  return {
    ...style,
    type: "ellipse",
    id,
    x: round(centre.x - START / 2),
    y: round(centre.y - START / 2),
    width: START,
    height: START,
    backgroundColor: "#000000",
  };
}
function endNode(id: string, centre: Point): Shapes {
  const dot = END - 12;
  return [
    {
      ...style,
      type: "ellipse",
      id,
      x: round(centre.x - END / 2),
      y: round(centre.y - END / 2),
      width: END,
      height: END,
      backgroundColor: "#ffffff",
      groupIds: [`${id}-group`],
    },
    {
      ...style,
      type: "ellipse",
      x: round(centre.x - dot / 2),
      y: round(centre.y - dot / 2),
      width: dot,
      height: dot,
      backgroundColor: "#000000",
      groupIds: [`${id}-group`],
    },
  ];
}

/*
 * What the behaviour diagrams follow: the use case diagrams' main actor and
 * its use cases, logging in and registering left to the diagram itself.
 */

/** The actor a sequence or activity diagram follows, when no use case diagram names one. */
export const defaultUmlActor: DiagramActor = { name: "User", cases: ["Place an order", "Make a payment"] };
const account = /\b(log|sign)[\s-]*(in|on|out)\b|\blogin\b|\bregist|\bsign[\s-]*up\b/i;

/** The first actor that isn't an administrator (with something to do), else the first, else the default. */
export function mainActor(actors: DiagramActor[]): DiagramActor {
  const named = actors
    .map((actor) => ({ name: actor.name.trim(), cases: actor.cases.map((name) => name.trim()).filter(Boolean) }))
    .filter((actor) => actor.name);
  const busy = named.filter((actor) => actor.cases.some((name) => !account.test(name)));
  return busy.find((actor) => !/admin/i.test(actor.name)) ?? busy[0] ?? named[0] ?? defaultUmlActor;
}

/** The actor's use cases besides logging in and registering, else the default's. */
const tasks = (actor: DiagramActor) => {
  const own = actor.cases.filter((name) => !account.test(name));
  return own.length > 0 ? own : defaultUmlActor.cases;
};

/** Words after a capital: "Borrow a book" → "Borrow a book", "view reports" → "View reports". */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/*
 * The sequence diagram: the main actor's first use case, as messages from
 * the actor to the interface, on to the server and the database and back.
 */

/** The lifelines after the actor's. */
export const sequenceLifelines = [":Interface", ":Server", ":Database"];
const HEAD_HEIGHT = 44;
/** From one lifeline to the next. */
const LIFELINE_GAP = 210;
const MESSAGE_GAP = 56;
const ACTIVATION = 12;

export function canvasOfSequence(actors: DiagramActor[]): Shapes {
  const actor = mainActor(actors);
  const task = tasks(actor)[0];
  const names = [actor.name, ...sequenceLifelines];
  const centres = names.map((_, index) => index * LIFELINE_GAP);
  const messages: { from: number; to: number; text: string; back: boolean }[] = [
    { from: 0, to: 1, text: sentence(task), back: false },
    { from: 1, to: 2, text: `${methodName(task)}()`, back: false },
    { from: 2, to: 3, text: "save / fetch data", back: false },
    { from: 3, to: 2, text: "result", back: true },
    { from: 2, to: 1, text: "response", back: true },
    { from: 1, to: 0, text: "show the result", back: true },
  ];
  const firstY = HEAD_HEIGHT + 60;
  const messageY = (index: number) => firstY + index * MESSAGE_GAP;
  const end = messageY(messages.length - 1) + 50;

  const shapes: Shapes = names.flatMap((name, index) => {
    const width = widthFor(name, 120);
    const head: Box = { id: `lifeline-${index}`, x: centres[index] - width / 2, y: 0, width, height: HEAD_HEIGHT };
    return [
      boxShape(head, name, { groupIds: [`lifeline-${index}-group`] }),
      {
        ...style,
        type: "line",
        ...path({ x: centres[index], y: HEAD_HEIGHT }, { x: centres[index], y: end }),
        strokeStyle: "dashed",
        groupIds: [`lifeline-${index}-group`],
      } satisfies ExcalidrawElementSkeleton,
    ];
  });

  // Each lifeline after the actor's is active from the message that reaches it to the one it sends back (its bar
  // grouped with it, to move together).
  for (let index = 1; index < names.length; index++) {
    const from = messages.findIndex((message) => message.to === index && !message.back);
    const to = messages.findLastIndex((message) => message.from === index && message.back);
    const y = messageY(from) - 8;
    shapes.push({
      ...style,
      type: "rectangle",
      x: centres[index] - ACTIVATION / 2,
      y,
      width: ACTIVATION,
      height: messageY(to) + 8 - y,
      backgroundColor: "#ffffff",
      groupIds: [`lifeline-${index}-group`],
    });
  }

  messages.forEach((message, index) => {
    const y = messageY(index);
    const rightward = message.to > message.from;
    // From the edge of the sender's activation bar to the edge of the receiver's (the actor has none).
    const edge = (lifeline: number, facing: number) =>
      centres[lifeline] + (lifeline === 0 ? 0 : (facing * ACTIVATION) / 2);
    const from = edge(message.from, rightward ? 1 : -1);
    const to = edge(message.to, rightward ? -1 : 1);
    shapes.push(
      arrow(
        [
          { x: from, y },
          { x: to, y },
        ],
        { dashed: message.back },
      ),
    );
    shapes.push(note(message.text, (from + to) / 2, y - 20));
  });
  return shapes;
}

/*
 * The activity diagram: from the start, logging in with a decision that
 * loops back while the details are wrong, then the main actor's use cases as
 * actions, logging out and the end.
 */

/** Most of the actor's use cases the activity diagram starts with. */
export const maxActivities = 4;
const ACTION_HEIGHT = 44;
const STEP = 40;
const DECISION = { width: 80, height: 56 };

export function canvasOfActivity(actors: DiagramActor[]): Shapes {
  const actions = ["Log in", ...tasks(mainActor(actors)).slice(0, maxActivities).map(sentence), "Log out"];
  const width = Math.max(...actions.map((text) => widthFor(text, 170)));
  const shapes: Shapes = [];
  let y = 0;
  const start = { id: "start", x: -START / 2, y, width: START, height: START };
  shapes.push(startNode(start.id, middle(start)));
  y += START + STEP;

  let previous: Box = start;
  const connect = (next: Box) => {
    shapes.push(arrow([bottom(previous), top(next)], { start: previous.id, end: next.id }));
    previous = next;
  };
  actions.forEach((text, index) => {
    const action: Box = { id: `action-${index}`, x: -width / 2, y, width, height: ACTION_HEIGHT };
    shapes.push(boxShape(action, text, { rounded: true }));
    connect(action);
    y += ACTION_HEIGHT + STEP;
    if (index !== 0) return;
    // After logging in: on to the work with the right details, back to logging in with the wrong ones.
    const decision: Box = { id: "decision", x: -DECISION.width / 2, y, ...DECISION };
    shapes.push({
      ...style,
      type: "diamond",
      id: decision.id,
      x: decision.x,
      y: decision.y,
      width: decision.width,
      height: decision.height,
      backgroundColor: "#ffffff",
    });
    connect(decision);
    shapes.push(note("[valid]", 34, y + DECISION.height + 6));
    const aside = width / 2 + 50;
    shapes.push(
      arrow([right(decision), { x: aside, y: middle(decision).y }, { x: aside, y: middle(action).y }, right(action)], {
        start: decision.id,
        end: action.id,
      }),
    );
    shapes.push(note("[invalid]", (right(decision).x + aside) / 2, middle(decision).y - 20));
    y += DECISION.height + STEP;
  });
  const end = { id: "end", x: -END / 2, y, width: END, height: END };
  shapes.push(...endNode(end.id, middle(end)));
  connect(end);
  return shapes;
}

/*
 * The state diagram: one record's life, from created to approved or
 * rejected, for the student to rename for an object of their system.
 */

export const umlStates = ["Created", "Pending", "Approved", "Rejected"];
const STATE = { width: 130, height: 50 };
const STATE_GAP = 110;

export function canvasOfStates(): Shapes {
  const row = STATE.height / 2;
  const state = (index: number, x: number, y: number): Box => ({ id: `state-${index}`, x, y, ...STATE });
  const start = { id: "start", x: 0, y: row - START / 2, width: START, height: START };
  const created = state(0, START + 70, 0);
  const pending = state(1, created.x + STATE.width + STATE_GAP, 0);
  const approved = state(2, pending.x + STATE.width + STATE_GAP, 0);
  const rejected = state(3, pending.x, STATE.height + 110);
  const end = { id: "end", x: approved.x + STATE.width + 70, y: row - END / 2, width: END, height: END };
  const states = [created, pending, approved, rejected];

  const shapes: Shapes = [
    startNode(start.id, middle(start)),
    ...states.map((box, index) => boxShape(box, umlStates[index], { rounded: true })),
    ...endNode(end.id, middle(end)),
  ];
  const transition = (from: Box, to: Box, points: Point[], event?: string, at?: Point) => {
    shapes.push(arrow(points, { start: from.id, end: to.id }));
    if (event && at) shapes.push(note(event, at.x, at.y));
  };
  const above = (from: Point, to: Point): Point => ({ x: (from.x + to.x) / 2, y: from.y - 22 });
  transition(start, created, [right(start), left(created)]);
  transition(created, pending, [right(created), left(pending)], "submit", above(right(created), left(pending)));
  transition(pending, approved, [right(pending), left(approved)], "approve", above(right(pending), left(approved)));
  transition(pending, rejected, [bottom(pending), top(rejected)], "reject", {
    x: bottom(pending).x + 30,
    y: (bottom(pending).y + top(rejected).y) / 2 - 8,
  });
  // A rejected record goes back to be changed and submitted again.
  const back = { x: created.x + STATE.width / 2, y: middle(rejected).y };
  transition(rejected, created, [left(rejected), back, bottom(created)], "edit", { x: back.x + 60, y: back.y - 22 });
  transition(approved, end, [right(approved), left(end)], "close", above(right(approved), left(end)));
  return shapes;
}

/*
 * The component diagram: an interface for each actor, the application
 * server they use and the database it keeps, each a UML component (a box
 * with the component icon), joined by dependencies.
 */

/** Most interfaces the component diagram starts with, one per actor. */
export const maxInterfaces = 3;
const COMPONENT = { width: 190, height: 70 };
const COMPONENT_GAP = 60;
const COMPONENT_DOWN = 140;

/** The component icon (a box with two tabs) in the box's top right corner, grouped with it. */
function componentIcon(box: Box, groupIds: string[]): Shapes {
  const x = box.x + box.width - 26;
  const y = box.y + 8;
  const part = (dx: number, dy: number, width: number, height: number): ExcalidrawElementSkeleton => ({
    ...style,
    type: "rectangle",
    x: x + dx,
    y: y + dy,
    width,
    height,
    backgroundColor: "#ffffff",
    groupIds,
  });
  return [part(0, 0, 16, 20), part(-5, 4, 10, 5), part(-5, 11, 10, 5)];
}

function component(box: Box, name: string): Shapes {
  const groupIds = [`${box.id}-group`];
  return [boxShape(box, `«component»\n${name}`, { groupIds }), ...componentIcon(box, groupIds)];
}

export function canvasOfComponents(actors: DiagramActor[]): Shapes {
  const named = [...new Set(actors.map((actor) => actor.name.trim()).filter(Boolean))];
  const interfaces = (named.length > 0 ? named.slice(0, maxInterfaces) : ["User", "Admin"]).map(
    (name) => `${name} Interface`,
  );
  const width = Math.max(COMPONENT.width, ...interfaces.map((name) => widthFor(name, COMPONENT.width) + 30));
  const across = interfaces.length * width + (interfaces.length - 1) * COMPONENT_GAP;
  const centre = across / 2;
  const server: Box = {
    id: "server",
    x: centre - width / 2,
    y: COMPONENT_DOWN,
    width,
    height: COMPONENT.height,
  };
  const database: Box = { ...server, id: "database", y: COMPONENT_DOWN * 2 };
  const shapes: Shapes = [];
  interfaces.forEach((name, index) => {
    const box: Box = {
      id: `interface-${index}`,
      x: index * (width + COMPONENT_GAP),
      y: 0,
      width,
      height: COMPONENT.height,
    };
    shapes.push(...component(box, name));
    // A dependency: the interface uses the server.
    const to = { x: centre + (index - (interfaces.length - 1) / 2) * 40, y: server.y };
    shapes.push(arrow([bottom(box), to], { start: box.id, end: server.id, dashed: true }));
  });
  shapes.push(...component(server, "Application Server"), ...component(database, "Database"));
  shapes.push(arrow([bottom(server), top(database)], { start: server.id, end: database.id, dashed: true }));
  return shapes;
}

/*
 * The deployment diagram: the client's device, the web server and the
 * database server as UML nodes (boxes drawn in 3D), what runs on each inside
 * it, and the connections between them.
 */

export const deploymentNodes = [
  { node: "Client Device", runs: "Web Browser" },
  { node: "Web Server", runs: "«artifact»\nApplication" },
  { node: "Database Server", runs: "«database»\nDatabase" },
];
export const deploymentLinks = ["HTTPS", "TCP/IP"];
const NODE = { width: 200, height: 160 };
const DEPTH = 16;
const NODE_GAP = 120;

function deploymentNode(box: Box, name: string, runs: string): Shapes {
  const groupIds = [`${box.id}-group`];
  const { x, y, width, height } = box;
  const inner = heightFor(runs, 50);
  return [
    boxShape(box, `«device»\n${name}`, { groupIds, verticalAlign: "top" }),
    // The top and the right side, drawn back from the front's corners.
    {
      ...style,
      type: "line",
      ...path(
        { x, y },
        { x: x + DEPTH, y: y - DEPTH },
        { x: x + width + DEPTH, y: y - DEPTH },
        { x: x + width + DEPTH, y: y + height - DEPTH },
        { x: x + width, y: y + height },
      ),
      groupIds,
    },
    { ...style, type: "line", ...path({ x: x + width, y }, { x: x + width + DEPTH, y: y - DEPTH }), groupIds },
    boxShape({ id: `${box.id}-runs`, x: x + 25, y: y + height - inner - 22, width: width - 50, height: inner }, runs, {
      groupIds,
    }),
  ];
}

export function canvasOfDeployment(): Shapes {
  const boxes = deploymentNodes.map((_, index): Box => ({
    id: `node-${index}`,
    x: index * (NODE.width + NODE_GAP),
    y: DEPTH,
    ...NODE,
  }));
  const shapes = boxes.flatMap((box, index) =>
    deploymentNode(box, deploymentNodes[index].node, deploymentNodes[index].runs),
  );
  deploymentLinks.forEach((link, index) => {
    const from = boxes[index];
    const to = boxes[index + 1];
    const y = middle(from).y;
    shapes.push(
      arrow(
        [
          { x: from.x + from.width + DEPTH, y },
          { x: to.x, y },
        ],
        { start: from.id, end: to.id, head: false },
      ),
    );
    shapes.push(note(link, (from.x + from.width + DEPTH + to.x) / 2, y - 22));
  });
  return shapes;
}

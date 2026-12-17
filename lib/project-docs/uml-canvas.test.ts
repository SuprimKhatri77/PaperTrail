import { describe, expect, test } from "bun:test";

import { canvasElementTypes } from "./model";
import {
  canvasOfActivity,
  canvasOfComponents,
  canvasOfDeployment,
  canvasOfSequence,
  canvasOfStates,
  defaultUmlActor,
  deploymentLinks,
  mainActor,
  maxActivities,
  maxInterfaces,
  sequenceLifelines,
  umlStates,
} from "./uml-canvas";
import type { DiagramActor } from "./use-case";

type Shapes = ReturnType<typeof canvasOfSequence>;
type Shape = Shapes[number];
type Placed = { id?: string; x: number; y: number; width: number; height: number; strokeStyle?: string };
const placed = (shape: Shape) => shape as unknown as Placed;
const textOf = (shape: Shape) =>
  "label" in shape && shape.label ? shape.label.text : "text" in shape ? (shape.text as string) : undefined;
const ofType = (shapes: Shapes, type: string) => shapes.filter((shape) => shape.type === type);
const ends = (arrow: Shape) => [
  "start" in arrow && arrow.start && "id" in arrow.start ? arrow.start.id : undefined,
  "end" in arrow && arrow.end && "id" in arrow.end ? arrow.end.id : undefined,
];

/** The default use case diagram's actors, A to Z, as the document hands them over. */
const defaults: DiagramActor[] = [
  { name: "Admin", cases: ["Log in", "Manage users", "View reports"] },
  { name: "User", cases: ["Register", "Update profile", "Log in"] },
];

const every = () => [
  canvasOfSequence(defaults),
  canvasOfActivity(defaults),
  canvasOfStates(),
  canvasOfComponents(defaults),
  canvasOfDeployment(),
];

describe("the UML starters", () => {
  test("draw only what the canvas keeps, and each line's ends are shapes in the drawing", () => {
    for (const shapes of every()) {
      const ids = shapes.map((shape) => placed(shape).id).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      for (const shape of shapes) {
        expect(canvasElementTypes as readonly string[]).toContain(shape.type);
        if (shape.type !== "arrow") continue;
        for (const id of ends(shape)) if (id) expect(ids).toContain(id);
      }
    }
  });

  test("follow the main actor: the first that isn't an administrator, with something besides logging in", () => {
    expect(mainActor(defaults).name).toBe("User");
    expect(mainActor([{ name: "Librarian", cases: ["Log in"] }, defaults[0]]).name).toBe("Admin");
    expect(mainActor([{ name: " ", cases: [] }])).toEqual(defaultUmlActor);
    expect(mainActor([{ name: "Guest", cases: ["Sign up"] }]).name).toBe("Guest");
  });
});

describe("the sequence diagram's starter", () => {
  test("the main actor's first use case, through the interface, the server and the database, and back", () => {
    const shapes = canvasOfSequence(defaults);
    expect(
      ofType(shapes, "rectangle")
        .filter((shape) => textOf(shape))
        .map(textOf),
    ).toEqual(["User", ...sequenceLifelines]);
    // Each lifeline a dashed line under its head; an activation bar on each but the actor's.
    expect(ofType(shapes, "line").every((line) => placed(line).strokeStyle === "dashed")).toBe(true);
    expect(ofType(shapes, "rectangle").filter((shape) => !textOf(shape))).toHaveLength(3);
    const messages = ofType(shapes, "arrow");
    expect(messages.map((arrow) => placed(arrow).strokeStyle === "dashed")).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(ofType(shapes, "text").map(textOf).slice(0, 2)).toEqual(["Update profile", "updateProfile()"]);
    // Top to bottom, in the order they're sent.
    const ys = messages.map((arrow) => placed(arrow).y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });

  test("starts from an order when no use case diagram names anyone", () => {
    expect(ofType(canvasOfSequence([]), "text").map(textOf)[0]).toBe("Place an order");
  });
});

describe("the activity diagram's starter", () => {
  test("logging in, a decision looping back, the actor's use cases, logging out, top to bottom", () => {
    const shapes = canvasOfActivity(defaults);
    const actions = ofType(shapes, "rectangle");
    expect(actions.map(textOf)).toEqual(["Log in", "Update profile", "Log out"]);
    expect(actions.map((action) => placed(action).y)).toEqual(
      [...actions.map((action) => placed(action).y)].sort((a, b) => a - b),
    );
    expect(ofType(shapes, "diamond")).toHaveLength(1);
    expect(ofType(shapes, "text").map(textOf)).toEqual(["[valid]", "[invalid]"]);
    // [invalid] goes back to logging in.
    expect(ofType(shapes, "arrow").some((arrow) => ends(arrow).join() === "decision,action-0")).toBe(true);
    // A filled start, and an end of a dot in a ring.
    expect(ofType(shapes, "ellipse")).toHaveLength(3);
  });

  test(`at most ${maxActivities} of the actor's use cases`, () => {
    const busy = [{ name: "Member", cases: ["One", "Two", "Three", "Four", "Five", "Six"] }];
    expect(ofType(canvasOfActivity(busy), "rectangle").map(textOf)).toEqual([
      "Log in",
      "One",
      "Two",
      "Three",
      "Four",
      "Log out",
    ]);
  });
});

describe("the state diagram's starter", () => {
  test("a record's states with the events between them, from the start to the end", () => {
    const shapes = canvasOfStates();
    expect(ofType(shapes, "rectangle").map(textOf)).toEqual(umlStates);
    expect(ofType(shapes, "text").map(textOf)).toEqual(["submit", "approve", "reject", "edit", "close"]);
    const transitions = ofType(shapes, "arrow").map((arrow) => ends(arrow).join());
    expect(transitions).toEqual([
      "start,state-0",
      "state-0,state-1",
      "state-1,state-2",
      "state-1,state-3",
      "state-3,state-0",
      "state-2,end",
    ]);
  });
});

describe("the component diagram's starter", () => {
  test("an interface for each actor, using the application server, which uses the database", () => {
    const shapes = canvasOfComponents(defaults);
    const named = ofType(shapes, "rectangle").filter((shape) => textOf(shape));
    expect(named.map(textOf)).toEqual([
      "«component»\nAdmin Interface",
      "«component»\nUser Interface",
      "«component»\nApplication Server",
      "«component»\nDatabase",
    ]);
    // Each has the component icon, grouped with it.
    expect(ofType(shapes, "rectangle")).toHaveLength(named.length * 4);
    const dependencies = ofType(shapes, "arrow");
    expect(dependencies.map((arrow) => ends(arrow).join())).toEqual([
      "interface-0,server",
      "interface-1,server",
      "server,database",
    ]);
    expect(dependencies.every((arrow) => placed(arrow).strokeStyle === "dashed")).toBe(true);
  });

  test(`at most ${maxInterfaces} interfaces; User and Admin when no one is named`, () => {
    const many = ["A", "B", "C", "D"].map((name) => ({ name, cases: [] }));
    expect(ofType(canvasOfComponents(many), "arrow")).toHaveLength(maxInterfaces + 1);
    const none = ofType(canvasOfComponents([]), "rectangle").map(textOf).filter(Boolean);
    expect(none.slice(0, 2)).toEqual(["«component»\nUser Interface", "«component»\nAdmin Interface"]);
  });
});

describe("the deployment diagram's starter", () => {
  test("three nodes in 3D with what runs on each, joined by HTTPS and TCP/IP", () => {
    const shapes = canvasOfDeployment();
    const nodes = ofType(shapes, "rectangle").filter((shape) => /«device»/.test(textOf(shape) ?? ""));
    expect(nodes.map(textOf)).toEqual(["«device»\nClient Device", "«device»\nWeb Server", "«device»\nDatabase Server"]);
    // The top and the side of each node.
    expect(ofType(shapes, "line")).toHaveLength(nodes.length * 2);
    expect(ofType(shapes, "text").map(textOf)).toEqual(deploymentLinks);
    expect(ofType(shapes, "arrow").map((arrow) => ends(arrow).join())).toEqual(["node-0,node-1", "node-1,node-2"]);
  });
});

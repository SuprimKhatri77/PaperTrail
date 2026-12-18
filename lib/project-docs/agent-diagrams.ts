import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasOfClassModel } from "./class-canvas";
import { canvasOfDataFlow } from "./data-flow-canvas";
import { diagramCaptions } from "./diagram-captions";
import { canvasOfErModel } from "./er-canvas";
import {
  type FigureBlock,
  maxUseCaseActors,
  maxUseCases,
  newId,
  type UseCase,
  type UseCaseDiagram,
  type UseCaseRelation,
} from "./model";
import { defaultUseCase } from "./use-case";

/*
 * The diagrams the student's agent writes (agent.ts): an ER, data flow, class
 * or use case diagram, as a few lines in a format of our own, one thing a
 * line ("Entity: Token (token_id PK, number, status)"), shown to the agent by
 * example. Lines are easier for an agent to keep to than Mermaid, and easier
 * to read back: a line that isn't understood is left out, not the diagram.
 *
 * A use case diagram becomes the figure's lists, which the pages draw. The
 * others are laid out as canvas shapes (er-canvas.ts, data-flow-canvas.ts,
 * class-canvas.ts), which the browser turns into the figure's drawing, to
 * change on the canvas like one the student drew.
 */

export type AgentDiagramKind = "useCase" | "entityRelationship" | "dataFlow" | "class";

/** The diagram a figure is, or would be by its caption, when the agent can write it; else null. */
export function agentDiagramOf(block: FigureBlock): AgentDiagramKind | null {
  if (block.gantt) return null;
  const kind = block.diagram?.kind;
  if (kind)
    return kind === "useCase" || kind === "entityRelationship" || kind === "dataFlow" || kind === "class" ? kind : null;
  // Most specific first: "Use Case Diagram" before a class diagram's, and "Entity Relationship" before anything.
  for (const each of ["useCase", "entityRelationship", "dataFlow", "class"] as const) {
    if (diagramCaptions[each].test(block.caption)) return each;
  }
  return null;
}

/* The models read from the agent's lines. */

export type ErModel = {
  entities: { name: string; attributes: { name: string; key: boolean }[] }[];
  relationships: { from: string; to: string; fromCard: string; toCard: string; name: string }[];
};

export type DataFlowModel = {
  process: string;
  /** Each external entity, with what flows from it into the system and back. */
  entities: { name: string; inputs: string[]; outputs: string[] }[];
};

export type ClassRelationKind = "association" | "inheritance" | "aggregation" | "composition";
export type ClassModel = {
  classes: { name: string; attributes: string[]; methods: string[] }[];
  relations: { kind: ClassRelationKind; from: string; to: string; fromMany: string; toMany: string; name: string }[];
};

/** Most of each a diagram takes from the agent: about what a page holds. */
export const agentDiagramLimits = {
  entities: 8,
  attributes: 6,
  dataFlowEntities: 6,
  flowsEachWay: 3,
  classes: 9,
  members: 8,
} as const;

/** A line of the agent's diagram: its keyword ("entity") and the rest, without bullets, numbers or bold. */
function itemsOf(body: string) {
  return body.split("\n").flatMap((raw) => {
    const line = raw
      .replace(/\*\*|__|`/g, "")
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
      .trim();
    const item = /^([a-z][a-z -]*?)\s*:\s*(.+)$/i.exec(line);
    return item ? [{ keyword: item[1].toLowerCase().replace(/[\s-]+/g, " "), rest: item[2].trim() }] : [];
  });
}

/** "Patient (patient_id PK, name)" → the name and the parts in brackets, split on commas outside brackets. */
function nameWithList(text: string): { name: string; list: string[] } {
  const open = text.indexOf("(");
  if (open < 0 || !text.trimEnd().endsWith(")")) return { name: clean(text), list: [] };
  return { name: clean(text.slice(0, open)), list: splitList(text.slice(open + 1, text.trimEnd().length - 1)) };
}

/** Splits on commas (or semicolons) that aren't inside brackets: "a, assign(doctor, time)" → 2. */
function splitList(text: string) {
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of text) {
    if (character === "(" || character === "[" || character === "<") depth++;
    if (character === ")" || character === "]" || character === ">") depth = Math.max(0, depth - 1);
    if ((character === "," || character === ";") && depth === 0) {
      items.push(current);
      current = "";
    } else current += character;
  }
  items.push(current);
  return items.map(clean).filter(Boolean);
}

const clean = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/^["“']|["”']$/g, "")
    .trim();

/** Finds a name among `names` regardless of case and spacing ("token queue" is "TokenQueue"). */
function finder(names: () => string[]) {
  const squash = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return (name: string) => names().find((each) => squash(each) === squash(name));
}

/** "1", "N", "M", "*", "many" as Chen's 1, N and M. */
function chen(card: string) {
  const value = card.trim().toLowerCase();
  if (value === "1" || value === "one") return "1";
  if (value === "m") return "M";
  return "N";
}

/**
 * An ER diagram's lines: "Entity: Patient (patient_id PK, name, phone)" and
 * "Relationship: Patient 1-N Token (books)" (1-1, 1-N, N-1 or M-N). An entity
 * a relationship names that has no line of its own is added; the key is
 * marked PK (else the first attribute is it), and FK marks are dropped.
 */
export function parseEr(body: string): ErModel | null {
  const model: ErModel = { entities: [], relationships: [] };
  const find = finder(() => model.entities.map((entity) => entity.name));
  const entity = (name: string) => {
    const found = find(name);
    if (found) return found;
    if (model.entities.length >= agentDiagramLimits.entities) return null;
    model.entities.push({ name, attributes: [] });
    return name;
  };
  const relationships: string[] = [];
  for (const { keyword, rest } of itemsOf(body)) {
    if (/^(entity|table|strong entity|weak entity)$/.test(keyword)) {
      const { name, list } = nameWithList(rest);
      if (!name || find(name) || model.entities.length >= agentDiagramLimits.entities) continue;
      let attributes = list.map((item) => ({
        name: item
          .replace(/\s*\b(PK|FK|primary key|foreign key)\b\s*/gi, " ")
          .replace(/\s+/g, " ")
          .trim(),
        key: /\b(PK|primary key)\b/i.test(item),
      }));
      attributes = attributes.filter((attribute) => attribute.name);
      // The key first, and one only.
      const key = attributes.findIndex((attribute) => attribute.key);
      if (key > 0) attributes = [attributes[key], ...attributes.filter((_, index) => index !== key)];
      attributes = attributes.map((attribute, index) => ({ ...attribute, key: index === 0 }));
      model.entities.push({ name, attributes: attributes.slice(0, agentDiagramLimits.attributes) });
    } else if (/^(relationship|relation)s?$/.test(keyword)) relationships.push(rest);
  }
  for (const line of relationships) {
    const { name: link, list } = nameWithList(line);
    const match = /^(.+?)\s+(1|n|m|\*|one|many)\s*(?:-|:|–|to)\s*(1|n|m|\*|one|many)\s+(.+)$/i.exec(link);
    if (!match) continue;
    const from = entity(clean(match[1]));
    const to = entity(clean(match[4]));
    if (!from || !to) continue;
    let [fromCard, toCard] = [chen(match[2]), chen(match[3])];
    // Many on both sides is M to N.
    if (fromCard !== "1" && toCard !== "1") [fromCard, toCard] = ["M", "N"];
    model.relationships.push({ from, to, fromCard, toCard, name: list[0] ?? "Has" });
  }
  return model.entities.length > 0 ? model : null;
}

/** "->", "→" or ">" between two names. */
const arrow = /\s*(?:-+>|→|=>|>)\s*/;

/**
 * A context diagram's lines: "Process: QueueEase", "Entity: Patient" and
 * "Flow: Patient > System: Token request" (either way round; the system's
 * side is "System", the process's name, or anything that isn't an entity).
 */
export function parseDataFlow(body: string): DataFlowModel | null {
  const model: DataFlowModel = { process: "", entities: [] };
  const find = finder(() => model.entities.map((entity) => entity.name));
  const add = (name: string) => {
    const found = find(name);
    if (found) return model.entities.find((entity) => entity.name === found)!;
    if (model.entities.length >= agentDiagramLimits.dataFlowEntities) return null;
    const entity = { name, inputs: [], outputs: [] };
    model.entities.push(entity);
    return entity;
  };
  const flows: string[] = [];
  for (const { keyword, rest } of itemsOf(body)) {
    if (/^(process|system)$/.test(keyword)) model.process ||= clean(rest.replace(/^0\s+/, ""));
    else if (/^(external )?entit(y|ies)$|^external$/.test(keyword)) for (const name of splitList(rest)) add(name);
    else if (/^(data )?flows?$/.test(keyword)) flows.push(rest);
  }
  const isSystem = (name: string) =>
    /^(the )?(system|process|0)$/i.test(name) || (model.process && finder(() => [model.process])(name));
  for (const line of flows) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [from, to] = line.slice(0, colon).split(arrow).map(clean);
    const data = clean(line.slice(colon + 1));
    if (!from || !to || !data) continue;
    // From an entity into the system, or out of it to one.
    const inward = !isSystem(from) && (isSystem(to) || !find(to) || Boolean(find(from)));
    const entity = add(inward ? from : to);
    if (!entity) continue;
    const list = inward ? entity.inputs : entity.outputs;
    if (list.length < agentDiagramLimits.flowsEachWay && !list.includes(data)) list.push(data);
  }
  return model.entities.length > 0 ? model : null;
}

const multiplicity = /^(?:\d+|\*|n|m|\d+\.\.(?:\d+|\*|n))$/i;

/**
 * A class diagram's lines: "Class: Token | tokenNumber: int, status: String |
 * issue(), cancel()" (the parts after the name may be left out), then
 * "Association: Patient 1 -- * Token (books)", "Inheritance: Doctor > Staff",
 * "Aggregation: Department 1 -- * Doctor" or "Composition: Order 1 -- * Item".
 * "- " and "+ " go before attributes and methods that have none.
 */
export function parseClasses(body: string): ClassModel | null {
  const model: ClassModel = { classes: [], relations: [] };
  const find = finder(() => model.classes.map((each) => each.name));
  const add = (name: string) => {
    const found = find(name);
    if (found) return found;
    if (model.classes.length >= agentDiagramLimits.classes) return null;
    model.classes.push({ name, attributes: [], methods: [] });
    return name;
  };
  const relations: { kind: ClassRelationKind; rest: string }[] = [];
  for (const { keyword, rest } of itemsOf(body)) {
    if (keyword === "class" || keyword === "abstract class" || keyword === "interface") {
      const [head, ...parts] = rest.split("|");
      // "Token (tokenNumber: int; issue())" too: then fields are those without brackets.
      const { name, list } = nameWithList(head);
      const members =
        parts.length > 0
          ? parts.map(splitList)
          : [list.filter((item) => !item.includes("(")), list.filter((item) => item.includes("("))];
      const className = name.replace(/\s+/g, "");
      if (!className || find(className) || model.classes.length >= agentDiagramLimits.classes) continue;
      const [attributes = [], methods = []] = members;
      model.classes.push({
        name: className,
        attributes: attributes
          .slice(0, agentDiagramLimits.members)
          .map((item) => (/^[-+#~]\s/.test(item) ? item : `- ${item}`)),
        methods: methods
          .slice(0, agentDiagramLimits.members)
          .map((item) => (item.includes("(") ? item : `${item}()`))
          .map((item) => (/^[-+#~]\s/.test(item) ? item : `+ ${item}`)),
      });
    } else if (
      /^(association|associations|inheritance|generalization|extends|aggregation|composition)$/.test(keyword)
    ) {
      const kind: ClassRelationKind = /^(inheritance|generalization|extends)$/.test(keyword)
        ? "inheritance"
        : keyword === "aggregation" || keyword === "composition"
          ? keyword
          : "association";
      relations.push({ kind, rest });
    }
  }
  for (const { kind, rest } of relations) {
    const { name: link, list } = nameWithList(rest);
    let parts: string[];
    if (kind === "inheritance") parts = link.split(arrow).map(clean);
    else parts = link.split(/\s*(?:--+|—|–)\s*/).map(clean);
    if (parts.length !== 2) continue;
    const [left, right] = parts.map((part) => part.split(" "));
    // "Patient 1" and "* Token": the multiplicities are the words next to the line.
    const fromMany = kind !== "inheritance" && left.length > 1 && multiplicity.test(left.at(-1)!) ? left.pop()! : "";
    const toMany = kind !== "inheritance" && right.length > 1 && multiplicity.test(right[0]) ? right.shift()! : "";
    const from = add(left.join(""));
    const to = add(right.join(""));
    if (!from || !to || from === to) continue;
    model.relations.push({ kind, from, to, fromMany, toMany, name: kind === "association" ? (list[0] ?? "") : "" });
  }
  return model.classes.length > 0 ? model : null;
}

/**
 * A use case diagram's lines: "Actor: Patient", "Use case: Book a token
 * (Patient)" and "Include: Book a token > Log in" or "Extend: Get an SMS
 * alert > Book a token". An actor a use case names that has no line of its
 * own is added. Actors stand left and right in turn.
 */
export function parseUseCases(body: string): UseCaseDiagram | null {
  const diagram: UseCaseDiagram = { kind: "useCase", system: "", actors: [], cases: [], relations: [] };
  const findActor = finder(() => diagram.actors.map((each) => each.name));
  const actor = (name: string) => {
    const found = findActor(name);
    if (found) return diagram.actors.find((each) => each.name === found)!.id;
    if (diagram.actors.length >= maxUseCaseActors) return null;
    const id = newId();
    diagram.actors.push({ id, name, side: diagram.actors.length % 2 === 0 ? "left" : "right" });
    return id;
  };
  const findCase = finder(() => diagram.cases.map((each) => each.name));
  const relations: { kind: UseCaseRelation["kind"]; rest: string }[] = [];
  for (const { keyword, rest } of itemsOf(body)) {
    if (keyword === "actor" || keyword === "actors") for (const name of splitList(rest)) actor(name);
    else if (/^(use ?case|usecase)s?$/.test(keyword)) {
      const { name, list } = nameWithList(rest);
      if (!name || findCase(name) || diagram.cases.length >= maxUseCases) continue;
      const actors = list.flatMap((each) => actor(each) ?? []);
      diagram.cases.push({ id: newId(), name, actors: [...new Set(actors)] } satisfies UseCase);
    } else if (keyword === "include" || keyword === "includes") relations.push({ kind: "include", rest });
    else if (keyword === "extend" || keyword === "extends") relations.push({ kind: "extend", rest });
  }
  for (const { kind, rest } of relations) {
    const [from, to] = rest.split(arrow).map((name) => findCase(clean(name)));
    if (!from || !to || from === to) continue;
    const id = (name: string) => diagram.cases.find((each) => each.name === name)!.id;
    diagram.relations.push({ id: newId(), kind, from: id(from), to: id(to) });
  }
  // The system's box is left unnamed: the pages name it with the project's title.
  return diagram.cases.length > 0 ? diagram : null;
}

/** Whether a use case diagram is still the one a new figure starts with: nothing of the student's in it. */
export function isStarterUseCase(diagram: UseCaseDiagram) {
  const names = (each: UseCaseDiagram) => [
    ...each.actors.map((actor) => actor.name),
    ...each.cases.map(
      (item) => `${item.name}:${item.actors.map((id) => each.actors.find((a) => a.id === id)?.name).join(",")}`,
    ),
  ];
  return diagram.relations.length === 0 && JSON.stringify(names(diagram)) === JSON.stringify(names(defaultUseCase()));
}

/** A diagram read from the agent's lines: the use case diagram itself, or the canvas shapes of the others. */
export type ReadDiagram =
  | { kind: "useCase"; diagram: UseCaseDiagram; about: string }
  | { kind: Exclude<AgentDiagramKind, "useCase">; skeleton: ExcalidrawElementSkeleton[]; about: string };

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The agent's lines for a `kind` diagram, read; null when there's nothing to draw. */
export function readDiagram(kind: AgentDiagramKind, body: string, projectTitle: string): ReadDiagram | null {
  switch (kind) {
    case "useCase": {
      const diagram = parseUseCases(body);
      return diagram
        ? {
            kind,
            diagram,
            about: `${count(diagram.actors.length, "actor")}, ${count(diagram.cases.length, "use case")}`,
          }
        : null;
    }
    case "entityRelationship": {
      const model = parseEr(body);
      return model
        ? {
            kind,
            skeleton: canvasOfErModel(model),
            about: `${count(model.entities.length, "entity", "entities")}, ${count(model.relationships.length, "relationship")}`,
          }
        : null;
    }
    case "dataFlow": {
      const model = parseDataFlow(body);
      return model
        ? {
            kind,
            skeleton: canvasOfDataFlow(
              model.process || projectTitle,
              model.entities.map((entity) => entity.name),
              model.entities.map((entity) => ({ in: entity.inputs, out: entity.outputs })),
            ),
            about: `${count(model.entities.length, "external entity", "external entities")}`,
          }
        : null;
    }
    case "class": {
      const model = parseClasses(body);
      return model
        ? {
            kind,
            skeleton: canvasOfClassModel(model),
            about: `${count(model.classes.length, "class", "classes")}, ${count(model.relations.length, "relationship")}`,
          }
        : null;
    }
  }
}

/** What the outline asks of each diagram, after its "@@ Figure …" line. */
export const agentDiagramNotes: Record<AgentDiagramKind, string> = {
  entityRelationship:
    'An ER diagram, one line each: "Entity: Name (key PK, attribute, …)" for 4 to 7 entities with 3 to 5 attributes each, the key first and no foreign keys; then "Relationship: Entity 1-N Entity (verb)" for each relationship (1-1, 1-N or M-N).',
  dataFlow:
    'A context diagram (level 0 DFD), one line each: "Process: <the system\'s short name>", "Entity: Name" for each external entity (2 to 6), then "Flow: From > To: data" for each flow between an entity and the system, both ways.',
  class:
    'A class diagram, one line each: "Class: Name | attribute: Type, … | method(), …" for 4 to 8 classes; then "Association: Class 1 -- * Class (verb)", "Inheritance: Child > Parent", "Aggregation: Whole 1 -- * Part" or "Composition: Whole 1 -- * Part" for each relationship.',
  useCase:
    'A use case diagram, one line each: "Actor: Name" for each actor (2 to 5), "Use case: Name (Actor, Actor)" for each use case (6 to 15, short verb phrases), then "Include: Use case > Use case" or "Extend: Use case > Use case" where one applies.',
};

/** An example of each diagram's lines, for the prompt. */
export const agentDiagramExamples: Record<AgentDiagramKind, string> = {
  entityRelationship: [
    "Entity: Member (member_id PK, name, email)",
    "Entity: Book (book_id PK, title, author)",
    "Entity: Loan (loan_id PK, issue_date, due_date)",
    "Relationship: Member 1-N Loan (makes)",
    "Relationship: Book 1-N Loan (is lent in)",
  ].join("\n"),
  dataFlow: [
    "Process: LibraryHub",
    "Entity: Member",
    "Entity: Librarian",
    "Flow: Member > System: Loan request",
    "Flow: System > Member: Due date reminder",
    "Flow: Librarian > System: New book details",
  ].join("\n"),
  class: [
    "Class: Member | memberId: int, name: String | borrow(book: Book), returnBook()",
    "Class: Book | bookId: int, title: String | isAvailable()",
    "Association: Member 1 -- * Book (borrows)",
    "Inheritance: Librarian > Staff",
  ].join("\n"),
  useCase: [
    "Actor: Member",
    "Actor: Librarian",
    "Use case: Search books (Member, Librarian)",
    "Use case: Borrow a book (Member)",
    "Use case: Log in (Member, Librarian)",
    "Include: Borrow a book > Log in",
  ].join("\n"),
};

import { z } from "zod";

import { universityKeys } from "./universities";

/** The looks a document's lists can take (lib/project-docs/list-style.ts): bullets, 1., i., a. */
export const listStyles = ["disc", "decimal", "roman", "alpha"] as const;
export type ListStyle = (typeof listStyles)[number];

/*
 * A project document (the BCA project proposal or the final project report)
 * as the editor keeps it: the cover details, the front matter the student
 * writes (abstract; for the report also the acknowledgement and the
 * abbreviations) and an outline of numbered sections.
 * Body text is plain text with two marks (see markup.ts): **bold** and
 * *italic*; one line is one paragraph, and lines starting with "- " or "1. "
 * are list items. Figures and tables sit between text blocks. Images live
 * next to the document (storage.ts), referenced by id.
 */

/** Deepest heading level: 1 "4.", 2 "4.1", 3 "4.1.1". */
export const maxDepth = 3;

/**
 * Ids (sections, blocks, students, images) end up in the preview's HTML and
 * in IndexedDB keys; a draft file could carry anything, so only plain ids
 * (what newId makes) are accepted.
 */
const idSchema = z.string().regex(/^[\w-]{1,64}$/);

export const studentSchema = z.object({
  id: idSchema,
  name: z.string(),
  regNo: z.string(),
  rollNo: z.string(),
});

/** Most columns a Gantt chart has: about what fits across the page. */
export const maxGanttPeriods = 30;

export const ganttUnits = ["week", "month", "day"] as const;

/** The bar colours on offer (lib/project-docs/gantt.ts has the shades). */
export const ganttColors = ["grey", "blue", "green", "orange", "red", "purple"] as const;

/** One row of a Gantt chart: a task, or a step under the task above it (lib/project-docs/gantt.ts). */
const ganttTaskSchema = z.object({
  id: idSchema,
  name: z.string(),
  /** A step of the task above: indented, with a lighter bar. A task with steps spans them. */
  step: z.boolean(),
  /** The first and last column (week, month or day) it runs in, from 1. */
  start: z.number().int().min(1).max(maxGanttPeriods),
  end: z.number().int().min(1).max(maxGanttPeriods),
  /** A task's bar colour, grey when unset; its steps take a lighter shade of it (their own is ignored). */
  color: z.enum(ganttColors).optional(),
});

export const ganttSchema = z.object({
  unit: z.enum(ganttUnits),
  /** How many weeks (months, days) across. */
  periods: z.number().int().min(1).max(maxGanttPeriods),
  tasks: z.array(ganttTaskSchema),
});

/** Most actors and use cases a use case diagram takes: about what fits on a page. */
export const maxUseCaseActors = 12;
export const maxUseCases = 30;

export const useCaseSides = ["left", "right"] as const;
export const useCaseRelationKinds = ["include", "extend"] as const;

/*
 * A use case diagram (lib/project-docs/use-case.ts lays it out): the system's
 * box with its use cases, and the actors beside it, each joined to the cases
 * they use. Drawn the same every time from these lists; there is no free
 * placing.
 */
const useCaseActorSchema = z.object({
  id: idSchema,
  name: z.string(),
  /** Which side of the system it stands on. */
  side: z.enum(useCaseSides),
});

const useCaseSchema = z.object({
  id: idSchema,
  name: z.string(),
  /** The actors who use it (ids; ones no longer in the diagram are left out when drawn). */
  actors: z.array(idSchema),
});

/** «include»: `from` always does `to` too. «extend»: `from` sometimes adds to `to`. The arrow goes from → to. */
const useCaseRelationSchema = z.object({
  id: idSchema,
  kind: z.enum(useCaseRelationKinds),
  from: idSchema,
  to: idSchema,
});

const useCaseDiagramSchema = z.object({
  kind: z.literal("useCase"),
  /** The name on the system's box; empty, the project title is used. */
  system: z.string(),
  actors: z.array(useCaseActorSchema).max(maxUseCaseActors),
  cases: z.array(useCaseSchema).max(maxUseCases),
  relations: z.array(useCaseRelationSchema),
});

/**
 * Diagrams drawn only on the canvas, each from its starter: a data flow
 * diagram (a context diagram, lib/project-docs/data-flow-canvas.ts), a UML
 * class diagram (class-canvas.ts), an ER diagram (er-canvas.ts), and UML's
 * sequence, activity, state, component and deployment diagrams (uml-canvas.ts), and a system architecture
 * (architecture-canvas.ts).
 * There are no lists to keep; the figure's `canvas` is the whole of it.
 */
const dataFlowDiagramSchema = z.object({ kind: z.literal("dataFlow") });
const classDiagramSchema = z.object({ kind: z.literal("class") });
const entityRelationshipDiagramSchema = z.object({ kind: z.literal("entityRelationship") });
const sequenceDiagramSchema = z.object({ kind: z.literal("sequence") });
const activityDiagramSchema = z.object({ kind: z.literal("activity") });
const stateDiagramSchema = z.object({ kind: z.literal("state") });
const componentDiagramSchema = z.object({ kind: z.literal("component") });
const deploymentDiagramSchema = z.object({ kind: z.literal("deployment") });
const architectureDiagramSchema = z.object({ kind: z.literal("architecture") });

/**
 * A diagram; `kind` says which. A use case diagram is drawn from lists the
 * student fills in, and can be changed further on the canvas; the others are
 * drawn on the canvas.
 */
export const diagramSchema = z.discriminatedUnion("kind", [
  useCaseDiagramSchema,
  dataFlowDiagramSchema,
  classDiagramSchema,
  entityRelationshipDiagramSchema,
  sequenceDiagramSchema,
  activityDiagramSchema,
  stateDiagramSchema,
  componentDiagramSchema,
  deploymentDiagramSchema,
  architectureDiagramSchema,
]);

/**
 * Most shapes a canvas drawing keeps, and the longest its SVG may be: far
 * more than a diagram on one page needs. The canvas refuses to save past
 * them, since a draft that breaks them wouldn't open again.
 */
export const maxCanvasElements = 3000;
export const maxCanvasSvgLength = 5_000_000;

/**
 * The shapes a drawing may keep: what the canvas's own tools draw. Not its
 * web embeds or generated pages (Excalidraw shows those as frames that load
 * other sites or run a page's script, and a draft file is any JSON someone
 * sends), nor pictures (the draft keeps no image files for them).
 */
export const canvasElementTypes = [
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "freedraw",
  "text",
  "frame",
] as const;

/*
 * A diagram the student drew (or changed) on the canvas
 * (components/project-docs/diagram-canvas.tsx). The shapes are Excalidraw's,
 * kept as it saves them so the canvas opens again where they left it; the
 * SVG is what the pages and Word show. It belongs to the figure's diagram
 * (for a use case diagram, the lists it started from) and counts only while
 * that's there: see drawingOf in canvas.ts.
 */
export const canvasSchema = z.object({
  elements: z.array(z.looseObject({ id: z.string(), type: z.enum(canvasElementTypes) })).max(maxCanvasElements),
  /** The drawing as an SVG document (shown only as an image, never put in the page as markup). */
  svg: z.string().max(maxCanvasSvgLength),
  /** Its printed size in CSS pixels: at most the text width, and no taller than a page's figure (bounded loosely here). */
  width: z.number().positive().max(1000),
  height: z.number().positive().max(1000),
});

/** A table's text size in points: the body's, and the smallest a student can make it. */
export const tableTextSize = 12;
export const minTableTextSize = 9;
/** A Gantt chart's, smaller to start with: a column for every week. */
export const ganttTextSize = 10;
export const minGanttTextSize = 8;

const textBlockSchema = z.object({ id: idSchema, type: z.literal("text"), text: z.string() });
const figureBlockSchema = z.object({
  id: idSchema,
  type: z.literal("figure"),
  /** Key of the image in storage; null until one is picked. */
  imageId: idSchema.nullable(),
  caption: z.string(),
  /** Share of the text width the image takes, 20–100. */
  width: z.number().int().min(20).max(100),
  /**
   * Set, the figure is this Gantt chart instead of the image (drawn as a
   * table across the text width). The image stays set, for switching back.
   */
  gantt: ganttSchema.optional(),
  /** A Gantt chart's text size in points (minGanttTextSize to ganttTextSize); unset is ganttTextSize. */
  textSize: z.number().int().min(minGanttTextSize).max(ganttTextSize).optional(),
  /**
   * Set, the figure is this diagram instead of the image (drawn across the text width). The image stays set. A data
   * flow diagram shows only once drawn on the canvas (`canvas`).
   */
  diagram: diagramSchema.optional(),
  /**
   * Set, the figure is this canvas drawing instead (and instead of `diagram`,
   * which stays set: the canvas started from it, and can start again from it).
   */
  canvas: canvasSchema.optional(),
  /**
   * A drawn diagram's printed size, as a share of its full size (20–100): unset is all of it. Apart from `width`,
   * which is a picture's share of the text width.
   */
  scale: z.number().int().min(20).max(100).optional(),
});
const tableBlockSchema = z.object({
  id: idSchema,
  type: z.literal("table"),
  caption: z.string(),
  /** Cells by row; the first row is the bold header row. */
  rows: z.array(z.array(z.string())).min(1),
  /** Its text size in points (minTableTextSize to tableTextSize); unset is tableTextSize, the body's. */
  textSize: z.number().int().min(minTableTextSize).max(tableTextSize).optional(),
});
const referencesBlockSchema = z.object({
  id: idSchema,
  type: z.literal("references"),
  /** One reference per line, numbered [1], [2], … in the document. */
  text: z.string(),
});

/**
 * The report's supervisor log, as the approved report prints it: the
 * supervisor's and the project's names (from the details), the table of
 * meetings (no caption), then a signature for each student. Its section
 * starts a page, with the title centred.
 */
const supervisorLogBlockSchema = z.object({
  id: idSchema,
  type: z.literal("supervisorLog"),
  /** The table's cells by row; the first row is the bold header row. */
  rows: z.array(z.array(z.string())).min(1),
});

/**
 * One week of the internship report's weekly log, a page of its own as Pokhara's sample prints it: the intern's,
 * the project's and the organization's names (from the details), the week's date, then what they were responsible
 * for, what they did and what they noticed, each a bordered list with one point per row (no caption or number).
 * Each list is a point per line.
 */
const weekLogBlockSchema = z.object({
  id: idSchema,
  type: z.literal("weekLog"),
  /** The week's first day, as written, e.g. "2025-06-02". */
  date: z.string(),
  responsibilities: z.string(),
  activities: z.string(),
  observations: z.string(),
});

export const blockSchema = z.discriminatedUnion("type", [
  textBlockSchema,
  figureBlockSchema,
  tableBlockSchema,
  referencesBlockSchema,
  supervisorLogBlockSchema,
  weekLogBlockSchema,
]);

export type Section = {
  id: string;
  title: string;
  /** What the guidelines expect here, shown under the heading in the editor (not printed). */
  hint?: string;
  /**
   * Printed without a number, like the report's REFERENCES and APPENDIX
   * (top-level sections only; their sub-sections are unnumbered too).
   */
  unnumbered?: boolean;
  blocks: Block[];
  children: Section[];
};

export const sectionSchema: z.ZodType<Section> = z.lazy(() =>
  z.object({
    id: idSchema,
    title: z.string(),
    hint: z.string().optional(),
    unnumbered: z.boolean().optional(),
    blocks: z.array(blockSchema),
    children: z.array(sectionSchema),
  }),
);

export const detailsSchema = z.object({
  /** Project title, printed in quotes on the cover. */
  title: z.string(),
  college: z.string(),
  collegeAddress: z.string(),
  /**
   * Whose format the document follows (universities.ts). Drafts from before
   * there was a choice held the university's name as typed; they were all
   * written in Pokhara University's format, so they read as it.
   */
  university: z.enum(universityKeys).catch("pu"),
  department: z.string(),
  /** The line above the title, e.g. "A MINOR PROJECT PROPOSAL ON". */
  documentLabel: z.string(),
  submittedTo: z.string(),
  /** The italic line, e.g. "In Partial Fulfillment of the Requirement for the Bachelor's Degree of". */
  fulfillment: z.string(),
  degree: z.string(),
  /** Printed as written, e.g. "July, 2026". */
  date: z.string(),
  /** Key of the college's own cover logo in storage. */
  logoId: idSchema.nullable(),
  /**
   * Which logo the cover prints: a built-in university emblem, the college's own
   * image (logoId) or none. Missing in older drafts (logos.ts reads those).
   */
  logoSource: z.enum(["pu", "tu", "ku", "own", "none"]).optional(),
  /** How every list looks (lib/project-docs/list-style.ts); unset, the first list written decides. */
  listStyle: z.enum(listStyles).optional(),
  /** The Objectives' lists, when they differ from the rest; unset, they match. */
  objectivesListStyle: z.enum(listStyles).optional(),
  students: z.array(studentSchema),
  /*
   * The report's own fields (the proposal leaves them out). Defaults let
   * drafts saved before the report existed still open.
   */
  /** The line under the university, e.g. "Faculty of Science and Technology". */
  faculty: z.string().default(""),
  supervisor: z.string().default(""),
  /** The supervisor's academic designation, e.g. "Lecturer" (Tribhuvan's letters print it). */
  supervisorDesignation: z.string().default(""),
  /** The supervisor's department, e.g. "Department of Computer Science". */
  supervisorDepartment: z.string().default(""),
  /** Head of Department, who signs the letter of approval. */
  hod: z.string().default(""),
  /** The head of department's academic designation (Tribhuvan's letter of approval prints it). */
  hodDesignation: z.string().default(""),
  /** Key of the college letterhead (top of the letter of approval) in storage. */
  letterheadId: idSchema.nullable().default(null),
  /*
   * The internship report's own fields (the others leave them empty). Defaults let drafts saved before it existed
   * still open. The student's symbol number is their roll number (studentSchema's rollNo).
   */
  /** The intern's role or position, on the cover: AN INTERNSHIP REPORT AS "[role]" AT [organization]. */
  role: z.string().default(""),
  /** The organization the internship was at. */
  organization: z.string().default(""),
  /** The organization's mentor, who signs the Mentor's Recommendation. */
  mentor: z.string().default(""),
  /** The mentor's designation there, e.g. "Managing Director". */
  mentorDesignation: z.string().default(""),
  /** The place on the cover, above the date, e.g. "Butwal". */
  place: z.string().default(""),
});

export const docKinds = ["proposal", "report", "internship"] as const;
export type DocKind = (typeof docKinds)[number];

/**
 * Whether a kind is laid out as a report: chapters on pages of their own, front pages numbered i, ii, …, the lists of
 * figures and tables, an acknowledgement and abbreviations. The project report and the internship report are; the
 * proposal isn't. What only the project report has (its approval pages, the supervisor log, the defense slides)
 * still asks for "report".
 */
export function reportLike(kind: DocKind) {
  return kind !== "proposal";
}

export const projectDocSchema = z
  .object({
    version: z.literal(1),
    kind: z.enum(docKinds),
    details: detailsSchema,
    abstract: z.string(),
    /** Report only, on its own page before the abstract. */
    acknowledgement: z.string().default(""),
    /** Report only: one per line, "API: Application Programming Interface". */
    abbreviations: z.string().default(""),
    sections: z.array(sectionSchema),
    updatedAt: z.string(),
  })
  .transform((doc) => withSupervisorLog(doc));

export type Student = z.infer<typeof studentSchema>;
export type TextBlock = z.infer<typeof textBlockSchema>;
export type FigureBlock = z.infer<typeof figureBlockSchema>;
export type Gantt = z.infer<typeof ganttSchema>;
export type GanttTask = Gantt["tasks"][number];
export type GanttUnit = Gantt["unit"];
export type GanttColor = NonNullable<GanttTask["color"]>;
export type Diagram = z.infer<typeof diagramSchema>;
export type CanvasDrawing = z.infer<typeof canvasSchema>;
export type UseCaseDiagram = Extract<Diagram, { kind: "useCase" }>;
/** A diagram drawn only on the canvas (not a use case diagram). */
export type CanvasDiagramKind = Exclude<Diagram["kind"], "useCase">;
export type UseCaseActor = UseCaseDiagram["actors"][number];
export type UseCase = UseCaseDiagram["cases"][number];
export type UseCaseRelation = UseCaseDiagram["relations"][number];
export type UseCaseSide = UseCaseActor["side"];
export type TableBlock = z.infer<typeof tableBlockSchema>;
export type ReferencesBlock = z.infer<typeof referencesBlockSchema>;
export type SupervisorLogBlock = z.infer<typeof supervisorLogBlockSchema>;
export type WeekLogBlock = z.infer<typeof weekLogBlockSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Details = z.infer<typeof detailsSchema>;
export type ProjectDoc = z.infer<typeof projectDocSchema>;

export function newId() {
  return crypto.randomUUID();
}

export function textBlock(text = ""): TextBlock {
  return { id: newId(), type: "text", text };
}

export function figureBlock(caption = ""): FigureBlock {
  return { id: newId(), type: "figure", imageId: null, caption, width: 70 };
}

export function tableBlock(caption = "", columns = 3, rows = 3): TableBlock {
  return {
    id: newId(),
    type: "table",
    caption,
    rows: Array.from({ length: rows }, () => Array.from({ length: columns }, () => "")),
  };
}

export function referencesBlock(text = ""): ReferencesBlock {
  return { id: newId(), type: "references", text };
}

/** The supervisor log's columns, as the approved report heads them. */
export const supervisorLogColumns = [
  "Date",
  "Length of session",
  "Method of supervision",
  "Feedback from supervisor",
  "Signature of supervisor",
];

export function supervisorLogBlock(rows = 6): SupervisorLogBlock {
  return {
    id: newId(),
    type: "supervisorLog",
    rows: [[...supervisorLogColumns], ...Array.from({ length: rows }, () => supervisorLogColumns.map(() => ""))],
  };
}

export function weekLogBlock(date = ""): WeekLogBlock {
  return { id: newId(), type: "weekLog", date, responsibilities: "", activities: "", observations: "" };
}

/** A week log's list as its points: one per non-empty line, without a typed bullet. */
export function weekLogPoints(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•●▪◦]\s+)?/u, "").trim())
    .filter(Boolean);
}

/** The value after "Name of <label>:" on one of the text's lines, without its bold marks. */
function namedIn(text: string, label: string) {
  const line = text.split("\n").find((item) => new RegExp(`^[\\s*]*name of ${label}\\s*:`, "i").test(item));
  return line
    ? line
        .slice(line.indexOf(":") + 1)
        .replace(/\*/g, "")
        .trim()
    : "";
}

/**
 * A report from before the supervisor log was a block of its own, with it as
 * the first outlines had it: a text block with only the supervisor's and the
 * project's names, then a table captioned "Supervisor Log File". The two
 * become the log block (the table's rows kept), and names typed there fill
 * the details still empty. A log written any other way is left as it is.
 */
function withSupervisorLog<T extends { kind: DocKind; details: Details; sections: Section[] }>(doc: T): T {
  if (doc.kind !== "report") return doc;
  let details = doc.details;
  const upgrade = (sections: Section[]): Section[] =>
    sections.map((section) => {
      const blocks: Block[] = [];
      for (let index = 0; index < section.blocks.length; index++) {
        const block = section.blocks[index];
        const next = section.blocks[index + 1];
        const lines = block.type === "text" ? block.text.split("\n").filter((line) => line.trim()) : [];
        const names = lines.length > 0 && lines.every((line) => /^[\s*]*name of (supervisor|project)\s*:/i.test(line));
        if (block.type === "text" && names && next?.type === "table" && /supervisor log/i.test(next.caption)) {
          const supervisor = namedIn(block.text, "supervisor");
          const project = namedIn(block.text, "project");
          if (supervisor && !details.supervisor.trim()) details = { ...details, supervisor };
          if (project && !details.title.trim()) details = { ...details, title: project };
          blocks.push({ id: next.id, type: "supervisorLog", rows: next.rows });
          index++;
        } else blocks.push(block);
      }
      return { ...section, blocks, children: upgrade(section.children) };
    });
  const sections = upgrade(doc.sections);
  return { ...doc, details, sections };
}

export function newStudent(): Student {
  return { id: newId(), name: "", regNo: "", rollNo: "" };
}

/**
 * The students as the pages list them: A to Z by name (ignoring case and
 * accents), students without a name last in the order they were added. The
 * form keeps the order they were typed in.
 */
export function studentsInOrder<T extends { name: string }>(students: readonly T[]): T[] {
  const named = students.filter((student) => student.name.trim());
  const unnamed = students.filter((student) => !student.name.trim());
  const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  return [...named.sort((a, b) => collator.compare(a.name.trim(), b.name.trim())), ...unnamed];
}

/**
 * "[PU Reg.No- 2024-1-53-0112, Exam Roll No. 24530398]" under a student's name, or the half that's filled;
 * `short` is the university's ("PU").
 */
export function studentNumbers(short: string, regNo: string, rollNo: string) {
  const parts = [
    regNo.trim() && `${short} Reg.No- ${regNo.trim()}`,
    rollNo.trim() && `Exam Roll No. ${rollNo.trim()}`,
  ].filter(Boolean);
  return parts.length ? `[${parts.join(", ")}]` : "";
}

/** Image ids the document uses (cover logo, letterhead and figures). */
export function imageIdsOf(doc: ProjectDoc): string[] {
  const ids = new Set<string>();
  if (doc.details.logoId) ids.add(doc.details.logoId);
  if (doc.details.letterheadId) ids.add(doc.details.letterheadId);
  const walk = (sections: Section[]) => {
    for (const section of sections) {
      for (const block of section.blocks) if (block.type === "figure" && block.imageId) ids.add(block.imageId);
      walk(section.children);
    }
  };
  walk(doc.sections);
  return [...ids];
}

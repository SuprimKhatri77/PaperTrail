"use client";

import { ImageSquare, Minus, PencilSimple, Plus } from "@phosphor-icons/react";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import dynamic from "next/dynamic";
import { type ClipboardEvent, useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { inputClasses, Textarea } from "@/components/ui/input";
import { tableEdits } from "@/lib/project-docs/edit";
import { defaultGantt } from "@/lib/project-docs/gantt";
import { defaultUseCase, type DiagramActor } from "@/lib/project-docs/use-case";
import { canvasOfArchitecture } from "@/lib/project-docs/architecture-canvas";
import { diagramCaptions } from "@/lib/project-docs/diagram-captions";
import { canvasOfUseCases } from "@/lib/project-docs/use-case-canvas";
import { canvasOfDataFlow } from "@/lib/project-docs/data-flow-canvas";
import { canvasOfEntities } from "@/lib/project-docs/er-canvas";
import { canvasOfClasses } from "@/lib/project-docs/class-canvas";
import {
  canvasOfActivity,
  canvasOfComponents,
  canvasOfDeployment,
  canvasOfSequence,
  canvasOfStates,
} from "@/lib/project-docs/uml-canvas";
import type { PreviewImages } from "@/lib/project-docs/html";
import {
  type CanvasDiagramKind,
  type Diagram,
  type FigureBlock,
  ganttTextSize,
  minGanttTextSize,
  minTableTextSize,
  type ReferencesBlock,
  type SupervisorLogBlock,
  type TableBlock,
  tableTextSize,
  type TextBlock,
  type WeekLogBlock,
} from "@/lib/project-docs/model";
import { maxFigurePercent, minFigurePercent } from "@/lib/project-docs/images";
import { joinWrappedReferences } from "@/lib/project-docs/rich";
import { cn } from "@/lib/utils";
import { GanttEditor } from "./gantt-editor";
import { UseCaseEditor } from "./use-case-editor";
import { type ListsChoice, RichText } from "./rich-text";
import { changedSince, useLatest } from "./undo";

/*
 * Editors for the blocks inside a section. Each one gets its block and
 * returns a changed copy through onChange; the section editor handles
 * moving and removing them.
 */

/**
 * The diagrams drawn only on the canvas: what a picture figure's caption
 * says to offer one, what its starter is, and how the figure editor names it.
 */
const canvasDiagrams: Record<
  CanvasDiagramKind,
  {
    name: string;
    /** The caption a figure takes when it's switched to this diagram on the canvas. */
    title: string;
    draw: string;
    /** What the starter has, after "it starts with". */
    starts: string;
    /** What to do on the canvas next, said before it's drawn. */
    tip?: string;
    starter: (projectTitle: string, actors: DiagramActor[]) => ExcalidrawElementSkeleton[];
  }
> = {
  dataFlow: {
    name: "Data flow diagram",
    title: "Data Flow Diagram",
    draw: "Draw a data flow diagram",
    starts: "a context diagram of your system",
    starter: (title, actors) =>
      canvasOfDataFlow(
        title,
        actors.map((actor) => actor.name),
      ),
  },
  class: {
    name: "Class diagram",
    title: "Class Diagram",
    draw: "Draw a class diagram",
    starts: "a class for each actor of your use case diagram, its use cases as methods",
    starter: (_, actors) => canvasOfClasses(actors),
  },
  entityRelationship: {
    name: "ER diagram",
    title: "Entity Relationship Diagram",
    draw: "Draw an ER diagram",
    starts: "an entity for each actor of your use case diagram, with its attributes, joined by relationships",
    tip: "Rename the relationships and their 1 and N to what's true, and add your other entities.",
    starter: (_, actors) => canvasOfEntities(actors),
  },
  sequence: {
    name: "Sequence diagram",
    title: "Sequence Diagram",
    draw: "Draw a sequence diagram",
    starts:
      "your use case diagram's main actor doing its first use case, through the interface, the server and the database",
    tip: "Rename the messages for what really passes, and draw one for each main use case.",
    starter: (_, actors) => canvasOfSequence(actors),
  },
  activity: {
    name: "Activity diagram",
    title: "Activity Diagram",
    draw: "Draw an activity diagram",
    starts: "logging in, then your use case diagram's main actor's use cases as actions, to logging out",
    tip: "Add the steps and decisions in between, in the order they happen.",
    starter: (_, actors) => canvasOfActivity(actors),
  },
  state: {
    name: "State diagram",
    title: "State Diagram",
    draw: "Draw a state diagram",
    starts: "a record's states, from created to approved or rejected",
    tip: "Rename the states and events for one object of your system, such as an order or a booking.",
    starter: () => canvasOfStates(),
  },
  component: {
    name: "Component diagram",
    title: "Component Diagram",
    draw: "Draw a component diagram",
    starts: "an interface for each actor of your use case diagram, the application server and the database",
    tip: "Rename the components for your system's parts, and add the ones it has besides.",
    starter: (_, actors) => canvasOfComponents(actors),
  },
  deployment: {
    name: "Deployment diagram",
    title: "Deployment Diagram",
    draw: "Draw a deployment diagram",
    starts: "the client device, the web server and the database server, joined by HTTPS and TCP/IP",
    tip: "Rename the nodes and what runs on them for where your system really runs.",
    starter: () => canvasOfDeployment(),
  },
  architecture: {
    name: "System architecture",
    title: "System Architecture",
    draw: "Draw the system architecture",
    starts:
      "a client for each actor of your use case diagram, the application server with its modules, the database and outside services",
    tip: "Rename the parts for your system (its modules, the database you use, the services it calls), and add the ones it has besides.",
    starter: (title, actors) => canvasOfArchitecture(title, actors),
  },
};

type DiagramKind = Diagram["kind"];

/** Every diagram the canvas can switch a figure to, in the order its menu lists them. */
const switchKinds: { key: DiagramKind; name: string }[] = [
  { key: "useCase", name: "Use case diagram" },
  ...(Object.keys(canvasDiagrams) as CanvasDiagramKind[]).map((key) => ({ key, name: canvasDiagrams[key].name })),
];

/** A figure's caption once it's switched from one diagram to another: the new one's title, if it named the old one. */
function switchedCaption(caption: string, from: DiagramKind, to: DiagramKind) {
  if (caption.trim() && !diagramCaptions[from].test(caption)) return caption;
  return to === "useCase" ? "Use Case Diagram" : canvasDiagrams[to].title;
}

// The canvas (Excalidraw, large) loads when a canvas first opens, or earlier when the pointer or focus reaches the
// button that opens it.
const loadCanvas = () => import("./diagram-canvas");
const DiagramCanvas = dynamic(loadCanvas, {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 grid place-items-center bg-paper text-sm text-ink-muted">
      Opening the canvas…
    </div>
  ),
});

const sameRows = (a: string[][], b: string[][]) => JSON.stringify(a) === JSON.stringify(b);

const smallButton = "h-7 gap-1 px-2 text-xs";

/** Text with paragraphs, lists, **bold** and *italic* (lib/project-docs/markup.ts), edited as it will print. */
export function TextEditor({
  block,
  onChange,
  placeholder,
  label,
  lists,
}: {
  block: Pick<TextBlock, "text"> & Partial<Pick<TextBlock, "id">>;
  onChange: (text: string) => void;
  placeholder?: string;
  /** Accessible name of the text box. */
  label: string;
  lists?: ListsChoice;
}) {
  return (
    <RichText
      lists={lists}
      value={block.text}
      onChange={onChange}
      label={label}
      placeholder={
        placeholder ?? "Type, or paste from Word, Google Docs or a PDF. Start a line with “- ” or “1. ” for a list."
      }
    />
  );
}

export function ReferencesEditor({
  block,
  onChange,
}: {
  block: ReferencesBlock;
  onChange: (patch: Partial<ReferencesBlock>) => void;
}) {
  const current = useLatest(block.text);
  // A list copied from a PDF wraps each reference over several lines: join them, and let the student keep the raw paste.
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const text = event.clipboardData.getData("text/plain");
    const joined = joinWrappedReferences(text);
    if (joined === text) return;
    event.preventDefault();
    const field = event.currentTarget;
    const before = block.text.slice(0, field.selectionStart);
    const after = block.text.slice(field.selectionEnd);
    onChange({ text: before + joined + after });
    toast("Joined each reference's lines", {
      action: {
        label: "Keep as pasted",
        onClick: () =>
          current.current === before + joined + after ? onChange({ text: before + text + after }) : changedSince(),
      },
    });
  }

  return (
    <Textarea
      aria-label="References"
      value={block.text}
      onChange={(event) => onChange({ text: event.target.value })}
      onPaste={onPaste}
      placeholder={
        "One source per line, e.g. I. Sommerville, *Software Engineering*, 10th ed. Pearson, 2016.\nThey are numbered [1], [2], … for you. Pasting a list from a PDF or Word is fine."
      }
      rows={4}
      className="min-h-24 resize-y text-[13.5px] [field-sizing:content]"
    />
  );
}

/** A size as a share of something (`of`), 20–100 in steps of 5. */
function PercentSlider({
  label,
  value,
  of,
  onChange,
}: {
  label: string;
  value: number;
  of: string;
  onChange: (percent: number) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs text-ink-muted">
      <span className="flex justify-between gap-3">
        <span>{label}</span>
        <span className="tabular font-mono">
          {value}% {of}
        </span>
      </span>
      <input
        type="range"
        min={minFigurePercent}
        max={maxFigurePercent}
        step={5}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-ink"
      />
    </label>
  );
}

/** Text sizes from `largest` down to `smallest`, in points. */
const textSizes = (smallest: number, largest: number) =>
  Array.from({ length: largest - smallest + 1 }, (_, index) => largest - index);

/** A table's (or Gantt chart's) text size; the largest is the usual one. */
function TextSizeSelect({
  value,
  sizes,
  onChange,
}: {
  value: number;
  sizes: number[];
  onChange: (points: number) => void;
}) {
  return (
    <label className="flex items-end gap-3 text-xs text-ink-muted">
      <span className="pb-1.5">Text size</span>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="tabular h-7 cursor-pointer border-b border-line-strong bg-transparent font-mono text-sm text-ink outline-none focus:border-ink"
      >
        {sizes.map((points, index) => (
          <option key={points} value={points}>
            {points} pt{index === 0 ? " (usual)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FigureEditor({
  block,
  label,
  images,
  onChange,
  onPickImage,
  onRemoveImage,
  projectTitle,
  diagramActors,
}: {
  block: FigureBlock;
  /** "Figure 4.1" */
  label: string;
  images: PreviewImages;
  onChange: (patch: Partial<FigureBlock>) => void;
  /** Stores the file and sets it as this figure's image (throws with a message for the student). */
  onPickImage: (file: File) => Promise<void>;
  onRemoveImage: () => void;
  /** Names a use case diagram's system when it has no name of its own. */
  projectTitle: string;
  /** The actors the document's use case diagrams name (lib/project-docs/use-case.ts actorsInDiagrams). */
  diagramActors: DiagramActor[];
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const image = block.imageId ? images.get(block.imageId) : undefined;
  const gantt = useLatest(block.gantt);
  const diagram = useLatest(block.diagram);
  const drawing = useLatest(block.canvas);
  /** The canvas, when open: for the figure's diagram, or for the one a picture figure `becomes` on Done. */
  const [canvasOpen, setCanvasOpen] = useState<{ becomes?: CanvasDiagramKind } | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onPickImage(file);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't add that image.");
    } finally {
      setBusy(false);
    }
  }

  const captionField = (
    <div className="field">
      <input
        id={`${id}-caption`}
        className={inputClasses}
        placeholder=" "
        value={block.caption}
        onChange={(event) => onChange({ caption: event.target.value })}
      />
      <label htmlFor={`${id}-caption`} className="field-label">
        Caption ({label})
      </label>
    </div>
  );

  const switchLink = "w-fit text-xs text-ink-muted underline underline-offset-4 hover:text-ink";
  // A drawn diagram's size in the pages and Word; it can also be dragged there, as a picture can.
  const sizeSlider = (
    <PercentSlider
      label="Size"
      value={block.scale ?? 100}
      of="of its full size"
      onChange={(scale) => onChange({ scale: scale === 100 ? undefined : scale })}
    />
  );

  // The canvas opens with the drawing, else a starter: the use case diagram's lists as shapes, or the starter of a
  // diagram drawn only on the canvas (for a figure that is one, or a picture figure about to become one on Done: a
  // picture figure always opens it with `becomes`, so the data flow fallback is never used).
  const becomes = canvasOpen?.becomes;
  const startKind: DiagramKind = block.diagram?.kind ?? becomes ?? "dataFlow";
  /** A diagram's starter, for switching to it on the canvas: the use case diagram from the figure's lists if it has them. */
  const starterOf = (kind: DiagramKind) =>
    kind === "useCase"
      ? canvasOfUseCases(block.diagram?.kind === "useCase" ? block.diagram : defaultUseCase(), projectTitle)
      : canvasDiagrams[kind].starter(projectTitle, diagramActors);

  /** Done on a canvas switched to another diagram: the figure becomes it, the caption follows, and Undo goes back. */
  function becomeDiagram(kind: DiagramKind, drawn: NonNullable<FigureBlock["canvas"]>) {
    const before = { diagram: block.diagram, canvas: block.canvas, caption: block.caption };
    const next: Diagram =
      kind === "useCase" ? (block.diagram?.kind === "useCase" ? block.diagram : defaultUseCase()) : { kind };
    onChange({ diagram: next, canvas: drawn, caption: switchedCaption(block.caption, startKind, kind) });
    // "a use case diagram", "an ER diagram", "an activity diagram"
    const name = switchKinds
      .find((each) => each.key === kind)!
      .name.replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase());
    toast(`${label} is now ${/^(ER|a)/.test(name) ? "an" : "a"} ${name}`, {
      description: startKind === "useCase" ? "Its use case lists are gone with it; Undo brings them back." : undefined,
      action: {
        label: "Undo",
        onClick: () => (diagram.current === next ? onChange(before) : changedSince()),
      },
    });
  }

  const canvas = canvasOpen ? (
    <DiagramCanvas
      title={`${label} ${block.caption}`.trim()}
      switcher={{ current: startKind, kinds: switchKinds, starter: (key) => starterOf(key as DiagramKind) }}
      start={
        block.diagram && block.canvas
          ? { elements: block.canvas.elements }
          : {
              skeleton:
                block.diagram?.kind === "useCase"
                  ? canvasOfUseCases(block.diagram, projectTitle)
                  : canvasDiagrams[block.diagram?.kind ?? becomes ?? "dataFlow"].starter(projectTitle, diagramActors),
            }
      }
      onDone={(next, kind) => {
        if (kind !== startKind) becomeDiagram(kind as DiagramKind, next);
        else onChange({ diagram: block.diagram ?? { kind: startKind as CanvasDiagramKind }, canvas: next });
        setCanvasOpen(null);
      }}
      onClose={() => setCanvasOpen(null)}
    />
  ) : null;

  const openCanvas = (text: string, becomes?: CanvasDiagramKind) =>
    becomes ? (
      <button
        key={becomes}
        type="button"
        className={switchLink}
        onPointerEnter={() => void loadCanvas()}
        onFocus={() => void loadCanvas()}
        onClick={() => setCanvasOpen({ becomes })}
      >
        {text}
      </button>
    ) : (
      <Button
        variant="secondary"
        size="sm"
        className="w-fit"
        onPointerEnter={() => void loadCanvas()}
        onFocus={() => void loadCanvas()}
        onClick={() => setCanvasOpen({})}
      >
        <PencilSimple size={14} aria-hidden />
        {text}
      </Button>
    );

  if (block.gantt) {
    const chart = block.gantt;
    return (
      <div className="grid gap-4">
        {captionField}
        <TextSizeSelect
          value={block.textSize ?? ganttTextSize}
          sizes={textSizes(minGanttTextSize, ganttTextSize)}
          onChange={(textSize) => onChange({ textSize: textSize === ganttTextSize ? undefined : textSize })}
        />
        <GanttEditor gantt={chart} onChange={(next) => onChange({ gantt: next })} />
        <button
          type="button"
          className={switchLink}
          onClick={() => {
            onChange({ gantt: undefined });
            toast("Gantt chart removed", {
              action: {
                label: "Undo",
                onClick: () => (gantt.current === undefined ? onChange({ gantt: chart }) : changedSince()),
              },
            });
          }}
        >
          Use a picture instead
        </button>
      </div>
    );
  }

  if (block.diagram && block.diagram.kind !== "useCase") {
    const drawn = block.diagram;
    const about = canvasDiagrams[drawn.kind];
    const onCanvas = block.canvas;
    return (
      <div className="grid gap-4">
        {captionField}
        {openCanvas(onCanvas ? "Edit on canvas" : "Draw on canvas")}
        <p className="-mt-2 text-xs text-ink-muted">
          {onCanvas
            ? "Drawn on the canvas: open it again to change anything."
            : `Not drawn yet: it starts with ${about.starts}, to change on the canvas.${about.tip ? ` ${about.tip}` : ""}`}
        </p>
        {onCanvas ? sizeSlider : null}
        <button
          type="button"
          className={switchLink}
          onClick={() => {
            onChange({ diagram: undefined, canvas: undefined });
            toast(`${about.name} removed`, {
              action: {
                label: "Undo",
                onClick: () =>
                  diagram.current === undefined ? onChange({ diagram: drawn, canvas: onCanvas }) : changedSince(),
              },
            });
          }}
        >
          Use a picture instead
        </button>
        {canvas}
      </div>
    );
  }

  if (block.diagram) {
    const drawn = block.diagram;
    const onCanvas = block.canvas;
    return (
      <div className="grid gap-4">
        {captionField}
        {/* Above the lists, which run long: in sight without scrolling past them. */}
        {openCanvas("Edit on canvas")}
        {sizeSlider}
        {onCanvas ? (
          <p className="-mt-2 text-xs text-ink-muted">
            Drawn on the canvas, so changes go there now. Your lists are kept, to start again from them.
          </p>
        ) : (
          <UseCaseEditor
            diagram={drawn}
            onChange={(next) => onChange({ diagram: next })}
            projectTitle={projectTitle}
            names={diagramActors.map((actor) => actor.name)}
          />
        )}
        {onCanvas ? (
          <button
            type="button"
            className={switchLink}
            onClick={() => {
              onChange({ canvas: undefined });
              toast("Canvas drawing removed", {
                action: {
                  label: "Undo",
                  onClick: () =>
                    // Not once the figure has left its diagram: the drawing would be left on a picture.
                    drawing.current === undefined && diagram.current !== undefined
                      ? onChange({ canvas: onCanvas })
                      : changedSince(),
                },
              });
            }}
          >
            Start again from the lists
          </button>
        ) : null}
        <button
          type="button"
          className={switchLink}
          onClick={() => {
            onChange({ diagram: undefined, canvas: undefined });
            toast("Use case diagram removed", {
              action: {
                label: "Undo",
                onClick: () =>
                  diagram.current === undefined ? onChange({ diagram: drawn, canvas: onCanvas }) : changedSince(),
              },
            });
          }}
        >
          Use a picture instead
        </button>
        {canvas}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="grid content-start gap-1.5">
        <label
          htmlFor={`${id}-file`}
          className={cn(
            "group/pick relative grid aspect-[4/3] cursor-pointer place-items-center overflow-hidden border border-dashed border-line-strong bg-paper text-center transition-colors hover:border-ink/50",
            busy && "opacity-60",
          )}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not something next/image can optimise
            <img src={image.url} alt="" className="size-full object-contain p-1.5" />
          ) : (
            <span className="grid justify-items-center gap-1 px-2 text-xs text-ink-muted">
              <ImageSquare size={20} aria-hidden />
              Choose image
            </span>
          )}
          {image ? (
            <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-1 text-[11px] text-paper opacity-0 transition-opacity group-hover/pick:opacity-100">
              Replace
            </span>
          ) : null}
          <input
            id={`${id}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            onChange={(event) => {
              void pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {image ? (
          <button
            type="button"
            onClick={onRemoveImage}
            className="w-fit text-xs text-ink-muted underline underline-offset-4 hover:text-danger"
          >
            Remove image
          </button>
        ) : null}
        {/* Drafts started before charts existed have an empty "Gantt Chart" figure: offer to make it one. */}
        {!image && /gantt/i.test(block.caption) ? (
          <button type="button" className={switchLink} onClick={() => onChange({ gantt: defaultGantt() })}>
            Make a Gantt chart
          </button>
        ) : null}
        {/* Likewise, an empty "Use Case Diagram" figure from before diagrams could be drawn. */}
        {!image && diagramCaptions.useCase.test(block.caption) ? (
          <button
            type="button"
            className={switchLink}
            onClick={() => onChange({ diagram: defaultUseCase(), canvas: undefined })}
          >
            Draw a use case diagram
          </button>
        ) : null}
        {/* A diagram drawn only on the canvas (data flow, class, ER, UML) starts there, and becomes this figure on Done. */}
        {image
          ? null
          : (Object.keys(canvasDiagrams) as CanvasDiagramKind[])
              .filter((kind) => diagramCaptions[kind].test(block.caption))
              .map((kind) => openCanvas(canvasDiagrams[kind].draw, kind))}
      </div>
      <div className="grid content-start gap-4">
        {captionField}
        <PercentSlider
          label="Width"
          value={block.width}
          of="of the text width"
          onChange={(width) => onChange({ width })}
        />
        {error ? (
          <p className="text-xs text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {canvas}
    </div>
  );
}

/**
 * The report's supervisor log: the meetings table to fill in. The names above
 * it and the students' signatures under it come from the details.
 */
export function SupervisorLogEditor({
  block,
  onChange,
}: {
  block: SupervisorLogBlock;
  onChange: (patch: Partial<SupervisorLogBlock>) => void;
}) {
  return (
    <div className="grid gap-3">
      <p className="text-xs text-ink-muted">
        One row per meeting; your supervisor signs the last column by hand. The supervisor&apos;s and project&apos;s
        names above it and a signature for each student under it come from the cover details.
      </p>
      <TableEditor
        block={{ rows: block.rows }}
        label="Supervisor log"
        onChange={(patch) => onChange({ rows: patch.rows })}
      />
    </div>
  );
}

/** The internship report's week log's lists, as the sample heads them. */
const weekLogLists = [
  ["responsibilities", "Responsibilities", "What you were in charge of that week, one per line"],
  ["activities", "Activities", "What you did, a task per line"],
  ["observations", "Observations", "What you noticed or learned, one per line"],
] as const;

/** One week of the internship's log: its date and three lists, one point per line (each prints as a bordered row). */
export function WeekLogEditor({
  block,
  onChange,
}: {
  block: WeekLogBlock;
  onChange: (patch: Partial<WeekLogBlock>) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-4">
      <p className="text-xs text-ink-muted">
        A page of its own. Your name, the project and the company above it come from the cover details. Write one point
        per line in each list.
      </p>
      <div className="field max-w-xs">
        <input
          id={`${id}-date`}
          className={inputClasses}
          placeholder=" "
          value={block.date}
          onChange={(event) => onChange({ date: event.target.value })}
          autoComplete="off"
        />
        <label htmlFor={`${id}-date`} className="field-label">
          Date (the week&apos;s first day, e.g. 2025-06-02)
        </label>
      </div>
      {weekLogLists.map(([key, label, placeholder]) => (
        <div key={key} className="grid gap-1.5">
          <label htmlFor={`${id}-${key}`} className="text-xs font-medium text-ink-soft">
            {label}
          </label>
          <Textarea
            id={`${id}-${key}`}
            value={block[key]}
            onChange={(event) => onChange({ [key]: event.target.value })}
            placeholder={placeholder}
            rows={3}
            className="min-h-20 resize-y text-[13.5px] [field-sizing:content]"
          />
        </div>
      ))}
    </div>
  );
}

export function TableEditor({
  block,
  label,
  onChange,
}: {
  /** A table, or the supervisor log's (no caption, and its text the body's). */
  block: Pick<TableBlock, "rows"> & { caption?: string; textSize?: number };
  label: string;
  onChange: (patch: Partial<Pick<TableBlock, "rows" | "caption" | "textSize">>) => void;
}) {
  const id = useId();
  const rows = block.rows;
  const columns = Math.max(...rows.map((row) => row.length), 1);
  const setRows = (next: string[][]) => onChange({ rows: next });
  const current = useLatest(rows);
  // A column's remove button shows while the pointer is over the column or the cursor is in one of its cells.
  const [hoverColumn, setHoverColumn] = useState<number | null>(null);
  const [focusColumn, setFocusColumn] = useState<number | null>(null);

  /** Removing something with text in it can be undone (until the table changes again); an empty row or column just goes. */
  function removeWithUndo(next: string[][], removed: string[], name: string) {
    setRows(next);
    if (!removed.some((cell) => cell.trim())) return;
    toast(`${name} removed`, {
      action: { label: "Undo", onClick: () => (sameRows(current.current, next) ? setRows(rows) : changedSince()) },
    });
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    const text = event.clipboardData.getData("text/plain");
    // Several cells copied from Word, Excel or Sheets: fill the table from here.
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ""))) return;
    event.preventDefault();
    setRows(tableEdits.paste(rows, row, column, text));
  }

  return (
    <div className="grid gap-3">
      {block.caption === undefined ? null : (
        <div className="field">
          <input
            id={`${id}-caption`}
            className={inputClasses}
            placeholder=" "
            value={block.caption}
            onChange={(event) => onChange({ caption: event.target.value })}
          />
          <label htmlFor={`${id}-caption`} className="field-label">
            Caption ({label})
          </label>
        </div>
      )}
      {block.caption === undefined ? null : (
        <TextSizeSelect
          value={block.textSize ?? tableTextSize}
          sizes={textSizes(minTableTextSize, tableTextSize)}
          onChange={(textSize) => onChange({ textSize: textSize === tableTextSize ? undefined : textSize })}
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]" onMouseLeave={() => setHoverColumn(null)}>
          <thead>
            <tr>
              {Array.from({ length: columns }, (_, column) => (
                <th key={column} className="p-0 text-center font-normal" onMouseEnter={() => setHoverColumn(column)}>
                  <Tip label={`Remove column ${column + 1}`}>
                    <button
                      type="button"
                      aria-label={`Remove column ${column + 1}`}
                      disabled={columns === 1}
                      onClick={() =>
                        removeWithUndo(
                          tableEdits.removeColumn(rows, column),
                          rows.map((row) => row[column] ?? ""),
                          `Column ${column + 1}`,
                        )
                      }
                      className={cn(
                        "mx-auto grid size-6 place-items-center text-ink-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 pointer-coarse:opacity-100 disabled:hidden",
                        (column === hoverColumn || column === focusColumn) && "opacity-100",
                      )}
                    >
                      <Minus size={12} aria-hidden />
                    </button>
                  </Tip>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="group/row">
                {Array.from({ length: columns }, (_, column) => (
                  <td key={column} className="border border-line p-0" onMouseEnter={() => setHoverColumn(column)}>
                    <input
                      aria-label={`Row ${rowIndex + 1}, column ${column + 1}${rowIndex === 0 ? " (heading)" : ""}`}
                      value={row[column] ?? ""}
                      onChange={(event) => setRows(tableEdits.setCell(rows, rowIndex, column, event.target.value))}
                      onPaste={(event) => onPaste(event, rowIndex, column)}
                      onFocus={() => setFocusColumn(column)}
                      onBlur={() => setFocusColumn(null)}
                      className={cn(
                        "h-8 w-full min-w-24 bg-transparent px-2 outline-none focus:bg-sunken/70",
                        rowIndex === 0 && "font-semibold",
                      )}
                    />
                  </td>
                ))}
                <td className="w-8 pl-1" onMouseEnter={() => setHoverColumn(null)}>
                  <Tip label={`Remove row ${rowIndex + 1}`}>
                    <button
                      type="button"
                      aria-label={`Remove row ${rowIndex + 1}`}
                      disabled={rows.length === 1}
                      onClick={() => removeWithUndo(tableEdits.removeRow(rows, rowIndex), row, `Row ${rowIndex + 1}`)}
                      className="grid size-6 place-items-center text-ink-muted opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 hover:text-danger focus-visible:opacity-100 pointer-coarse:opacity-100 disabled:hidden"
                    >
                      <Minus size={12} aria-hidden />
                    </button>
                  </Tip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" className={smallButton} onClick={() => setRows(tableEdits.addRow(rows))}>
          <Plus size={12} aria-hidden /> Row
        </Button>
        <Button variant="ghost" className={smallButton} onClick={() => setRows(tableEdits.addColumn(rows))}>
          <Plus size={12} aria-hidden /> Column
        </Button>
        <span className="ml-auto text-[11px] text-ink-muted">
          The first row is the heading. Paste cells from Excel or Word into any cell.
        </span>
      </div>
    </div>
  );
}

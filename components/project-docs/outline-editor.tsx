"use client";

import {
  ArrowDown,
  ArrowUp,
  CaretDown,
  ChartBar,
  Hash,
  ImageSquare,
  ListNumbers,
  Paragraph,
  Plus,
  Table,
  Trash,
  TreeStructure,
  UsersThree,
} from "@phosphor-icons/react";
import { AlertDialog } from "radix-ui";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import {
  addSectionAfter,
  addSubsection,
  hasContent,
  insertBlock,
  moveBlock,
  moveSection,
  newSection,
  patchBlock,
  removeBlock,
  removeSection,
  updateSection,
} from "@/lib/project-docs/edit";
import { ganttFigure, hasGanttChart } from "@/lib/project-docs/gantt";
import { actorsInDiagrams, type DiagramActor, figureOfUseCases } from "@/lib/project-docs/use-case";
import type { PreviewImages } from "@/lib/project-docs/html";
import { plainText } from "@/lib/project-docs/markup";
import {
  type Block,
  type DocKind,
  figureBlock,
  maxDepth,
  referencesBlock,
  reportLike,
  supervisorLogBlock,
  weekLogBlock,
  type Section,
  tableBlock,
  textBlock,
} from "@/lib/project-docs/model";
import type { NumberedSection } from "@/lib/project-docs/numbering";
import { cn } from "@/lib/utils";
import {
  FigureEditor,
  ReferencesEditor,
  SupervisorLogEditor,
  TableEditor,
  TextEditor,
  WeekLogEditor,
} from "./block-editors";
import type { ListsChoice } from "./rich-text";

/*
 * The proposal's sections as an editable tree: rename, reorder, add a part
 * after or under one (three levels deep at most), remove. Each section holds
 * blocks: text, figures, tables, a reference list.
 */

type Props = {
  kind: DocKind;
  numbered: NumberedSection[];
  captions: Map<string, string>;
  images: PreviewImages;
  /** Applies a change to the sections as they are now (not as this render saw them). */
  update: (change: (sections: Section[]) => Section[]) => void;
  /** Stores an image and sets it on that figure. */
  onPickImage: (sectionId: string, blockId: string, file: File) => Promise<void>;
  /** Takes a figure's image out (the figure stays). */
  onRemoveImage: (blockId: string) => void;
  /** The list style menus: the document's, and the Objectives' for the sections in `objectivesIds`. */
  lists: { document: ListsChoice; objectives: ListsChoice; objectivesIds: ReadonlySet<string> };
  /** The project's title, naming a use case diagram's system when it has no name of its own. */
  projectTitle: string;
  /** The sections folded shut: only their heading shows. */
  collapsed: ReadonlySet<string>;
  /** Folds sections shut, or opens them. */
  onFold: (ids: readonly string[], shut: boolean) => void;
  /** How many things are left to fill in, by section id (counting its sub-sections'), for a folded one's summary. */
  toFill: ReadonlyMap<string, number>;
};

const iconButton =
  "grid size-7 place-items-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-30";

export function OutlineEditor(props: Props) {
  const { numbered, update } = props;
  // A document has one Gantt chart; "Add" offers it only to bring one back.
  const hasGantt = hasGanttChart(numbered);
  // Likewise one supervisor log, in a report.
  const hasLog = props.kind !== "report" || hasBlock(numbered, "supervisorLog");
  // The internship report's weeks: any number, each a page.
  const weeks = props.kind === "internship";
  const actors = actorsInDiagrams(numbered);
  return (
    <div className="grid">
      {numbered.map((section, index) => (
        <SectionEditor
          key={section.id}
          {...props}
          hasGantt={hasGantt}
          hasLog={hasLog}
          weeks={weeks}
          actors={actors}
          section={section}
          first={index === 0}
          last={index === numbered.length - 1}
        />
      ))}
      <div className="px-4 py-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => update((sections) => [...sections, newSection("New section")])}
        >
          <Plus size={14} aria-hidden /> Add a section
        </Button>
      </div>
    </div>
  );
}

function SectionEditor({
  section,
  first,
  last,
  hasGantt,
  hasLog,
  weeks,
  actors,
  ...props
}: Props & {
  section: NumberedSection;
  first: boolean;
  last: boolean;
  hasGantt: boolean;
  hasLog: boolean;
  weeks: boolean;
  actors: DiagramActor[];
}) {
  const { kind, captions, images, update, onPickImage, onRemoveImage, lists, projectTitle, collapsed, onFold, toFill } =
    props;
  // The report and the internship report print "Chapter 1" before a numbered top-level title; wider than "1.".
  const chapter = reportLike(kind) && section.depth === 1 && Boolean(section.number);
  // Under the title from sm; on a phone just in from the fold toggle, to leave the writing its width.
  const indent = chapter ? "pl-5 sm:pl-[7rem]" : "pl-5 sm:pl-[4.25rem]";
  const name = section.number || "unnumbered";
  const shut = collapsed.has(section.id);
  const heading =
    `${chapter ? "Chapter " : ""}${section.number} ${plainText(section.title).trim() || "Untitled section"}`.trim();

  function blockEditor(block: Block) {
    const change = (patch: Partial<Block>) => update((sections) => patchBlock(sections, section.id, block.id, patch));
    switch (block.type) {
      case "text":
        return (
          <TextEditor
            block={block}
            label={`${section.title || "Section"} text`}
            onChange={(text) => change({ text })}
            lists={lists.objectivesIds.has(section.id) ? lists.objectives : lists.document}
          />
        );
      case "figure":
        return (
          <FigureEditor
            block={block}
            label={captions.get(block.id) ?? "Figure"}
            images={images}
            onChange={change}
            onPickImage={(file) => onPickImage(section.id, block.id, file)}
            onRemoveImage={() => onRemoveImage(block.id)}
            projectTitle={projectTitle}
            diagramActors={actors}
          />
        );
      case "table":
        return <TableEditor block={block} label={captions.get(block.id) ?? "Table"} onChange={change} />;
      case "references":
        return <ReferencesEditor block={block} onChange={change} />;
      case "supervisorLog":
        return <SupervisorLogEditor block={block} onChange={change} />;
      case "weekLog":
        return <WeekLogEditor block={block} onChange={change} />;
    }
  }

  /** Removes a block at once (no dialog for every block), with an Undo in the toast. */
  function removeWithUndo(block: Block, index: number) {
    update((sections) => removeBlock(sections, section.id, block.id));
    toast(`${blockName(block, captions)} removed`, {
      action: { label: "Undo", onClick: () => update((sections) => insertBlock(sections, section.id, index, block)) },
    });
  }

  const titleSize =
    section.depth === 1
      ? "text-base font-semibold"
      : section.depth === 2
        ? "text-[15px] font-medium"
        : "text-sm font-medium";

  return (
    <section
      id={`edit-${section.id}`}
      aria-label={`${section.number} ${section.title}`.trim()}
      className={cn("min-w-0 scroll-mt-2", section.depth === 1 ? "border-b border-line" : "")}
    >
      <div className={cn("px-4 pt-5 pb-4", section.depth > 1 && "pl-0")}>
        <div className="group/head flex items-center gap-2">
          {/* The fold toggle and the number are one target: clicking either folds the section. */}
          <button
            type="button"
            aria-expanded={!shut}
            aria-controls={`body-${section.id}`}
            aria-label={`${shut ? "Expand" : "Collapse"} ${heading}`}
            onClick={() => onFold([section.id], !shut)}
            className={cn(
              "-ml-1 flex h-7 shrink-0 items-center gap-1 pl-1 text-left text-ink-muted transition-colors hover:text-ink",
              chapter ? "w-[6.25rem]" : "w-[3.5rem]",
            )}
          >
            <CaretDown
              size={13}
              aria-hidden
              className={cn("shrink-0 motion-safe:transition-transform", shut && "-rotate-90")}
            />
            <span className="tabular font-mono text-xs">
              {chapter
                ? `Chapter ${section.number}`
                : section.number
                  ? `${section.number}${section.depth === 1 ? "." : ""}`
                  : ""}
            </span>
          </button>
          <input
            aria-label={`Title of ${section.number ? "section " : ""}${name}${section.number ? "" : " section"}`}
            value={section.title}
            onChange={(event) => {
              const title = event.target.value;
              update((sections) => updateSection(sections, section.id, { title }));
            }}
            placeholder="Section title"
            className={cn(
              "h-8 min-w-0 flex-1 border-b border-transparent bg-transparent text-ink outline-none transition-colors hover:border-line-strong focus:border-ink",
              titleSize,
            )}
          />
          <div className="flex shrink-0 items-center opacity-60 transition-opacity group-hover/head:opacity-100 focus-within:opacity-100">
            <Tip label="Move section up">
              <button
                type="button"
                className={iconButton}
                disabled={first}
                onClick={() => update((sections) => moveSection(sections, section.id, -1))}
                aria-label="Move section up"
              >
                <ArrowUp size={14} aria-hidden />
              </button>
            </Tip>
            <Tip label="Move section down">
              <button
                type="button"
                className={iconButton}
                disabled={last}
                onClick={() => update((sections) => moveSection(sections, section.id, 1))}
                aria-label="Move section down"
              >
                <ArrowDown size={14} aria-hidden />
              </button>
            </Tip>
            {section.depth === 1 ? (
              <Tip
                label={
                  section.unnumbered
                    ? "Number this heading again"
                    : "Leave this heading unnumbered, like REFERENCES (no “5.” in front)"
                }
              >
                <button
                  type="button"
                  className={cn(iconButton, section.unnumbered && "bg-sunken text-ink")}
                  aria-pressed={Boolean(section.unnumbered)}
                  onClick={() =>
                    update((sections) => updateSection(sections, section.id, { unnumbered: !section.unnumbered }))
                  }
                  aria-label="Unnumbered heading"
                >
                  <Hash size={14} aria-hidden />
                </button>
              </Tip>
            ) : null}
            {section.depth < maxDepth ? (
              <Tip
                label={
                  section.number
                    ? `Add sub-section ${section.number}.${section.children.length + 1}`
                    : "Add a sub-section"
                }
              >
                <button
                  type="button"
                  className={iconButton}
                  onClick={() => {
                    onFold([section.id], false);
                    update((sections) => addSubsection(sections, section.id, newSection("New sub-section")));
                  }}
                  aria-label="Add a sub-section"
                >
                  <TreeStructure size={14} aria-hidden />
                </button>
              </Tip>
            ) : null}
            <RemoveSection
              section={section}
              onConfirm={() => update((sections) => removeSection(sections, section.id))}
            />
          </div>
        </div>
        {shut ? (
          <button
            type="button"
            onClick={() => onFold([section.id], false)}
            className={cn(
              "mt-0.5 block text-left text-[12.5px] text-ink-muted transition-colors hover:text-ink",
              indent,
            )}
          >
            {foldedSummary(section, toFill.get(section.id) ?? 0)}
          </button>
        ) : null}
        {section.hint && !shut ? (
          <p className={cn("mt-1 text-[12.5px] leading-snug text-ink-muted", indent)}>{section.hint}</p>
        ) : null}

        <div id={`body-${section.id}`} hidden={shut} className={cn("mt-3 grid gap-4", indent)}>
          {section.blocks.map((block, index) => (
            <div key={block.id} className="group/block relative grid gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-ink-muted">{blockName(block, captions)}</span>
                <span className="flex items-center opacity-0 transition-opacity group-hover/block:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
                  <Tip label="Move up">
                    <button
                      type="button"
                      className={iconButton}
                      disabled={index === 0}
                      onClick={() => update((sections) => moveBlock(sections, section.id, block.id, -1))}
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} aria-hidden />
                    </button>
                  </Tip>
                  <Tip label="Move down">
                    <button
                      type="button"
                      className={iconButton}
                      disabled={index === section.blocks.length - 1}
                      onClick={() => update((sections) => moveBlock(sections, section.id, block.id, 1))}
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} aria-hidden />
                    </button>
                  </Tip>
                  <Tip label={`Remove ${blockName(block, captions).toLowerCase()}`}>
                    <button
                      type="button"
                      className={cn(iconButton, "hover:text-danger")}
                      onClick={() => removeWithUndo(block, index)}
                      aria-label={`Remove ${blockName(block, captions).toLowerCase()}`}
                    >
                      <Trash size={13} aria-hidden />
                    </button>
                  </Tip>
                </span>
              </div>
              {blockEditor(block)}
            </div>
          ))}
          <AddBlock
            gantt={!hasGantt}
            log={!hasLog}
            week={weeks}
            onAdd={(block) => update((sections) => insertBlock(sections, section.id, Number.MAX_SAFE_INTEGER, block))}
          />
        </div>
      </div>

      {section.children.length && !shut ? (
        // Sub-sections hang off a tree line, like the catalog's. From lg it runs on from the line beside the top bar's
        // button while the parts list is closed (3.25rem wide, its border the last pixel: editor.tsx TopBar).
        <div className="ml-[2.1rem] border-l border-line pl-4 lg:ml-[calc(3.25rem-1px)]">
          {section.children.map((child, index) => (
            <SectionEditor
              key={child.id}
              {...props}
              hasGantt={hasGantt}
              hasLog={hasLog}
              weeks={weeks}
              actors={actors}
              section={child}
              first={index === 0}
              last={index === section.children.length - 1}
            />
          ))}
        </div>
      ) : null}

      {section.depth === 1 ? (
        <div className={cn("px-4 pb-4", chapter ? "pl-9 sm:pl-[8rem]" : "pl-9 sm:pl-[5.25rem]")}>
          <button
            type="button"
            onClick={() => update((sections) => addSectionAfter(sections, section.id, newSection("New section")))}
            className="inline-flex items-center gap-1 text-xs text-ink-muted transition-colors hover:text-ink"
          >
            <Plus size={12} aria-hidden /> Section after {section.number || section.title || "this one"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/**
 * What a folded section holds, in place of it: whether anything in it is left to fill in, then its parts, e.g.
 * "2 to fill in · 2 blocks · 3 sub-sections, folded" or "Filled in · 1 block, folded".
 */
function foldedSummary(section: Section, toFill: number) {
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const parts = [
    toFill ? `${toFill} to fill in` : "Filled in",
    section.blocks.length ? count(section.blocks.length, "block") : "",
    section.children.length ? count(section.children.length, "sub-section") : "",
  ].filter(Boolean);
  return `${parts.join(" · ")}, folded`;
}

/** Whether a block of `type` is anywhere in the sections. */
function hasBlock(sections: Section[], type: Block["type"]): boolean {
  return sections.some(
    (section) => section.blocks.some((block) => block.type === type) || hasBlock(section.children, type),
  );
}

function blockName(block: Block, captions: Map<string, string>) {
  if (block.type === "text") return "Text";
  if (block.type === "references") return "References";
  if (block.type === "supervisorLog") return "Supervisor log";
  if (block.type === "weekLog") return "Week log";
  return captions.get(block.id) ?? (block.type === "figure" ? "Figure" : "Table");
}

function AddBlock({
  onAdd,
  gantt,
  log,
  week,
}: {
  onAdd: (block: Block) => void;
  gantt: boolean;
  log: boolean;
  /** The internship report's week log. */
  week: boolean;
}) {
  const options: { label: string; icon: ReactNode; make: () => Block }[] = [
    { label: "Text", icon: <Paragraph size={13} aria-hidden />, make: () => textBlock() },
    { label: "Figure", icon: <ImageSquare size={13} aria-hidden />, make: () => figureBlock() },
    { label: "Table", icon: <Table size={13} aria-hidden />, make: () => tableBlock() },
    ...(gantt ? [{ label: "Gantt chart", icon: <ChartBar size={13} aria-hidden />, make: () => ganttFigure() }] : []),
    { label: "Use case diagram", icon: <UsersThree size={13} aria-hidden />, make: () => figureOfUseCases() },
    { label: "References", icon: <ListNumbers size={13} aria-hidden />, make: () => referencesBlock() },
    // The report's supervisor log, to bring it back if removed.
    ...(log
      ? [{ label: "Supervisor log", icon: <Table size={13} aria-hidden />, make: () => supervisorLogBlock() }]
      : []),
    ...(week ? [{ label: "Week log", icon: <Table size={13} aria-hidden />, make: () => weekLogBlock() }] : []),
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
      <span className="font-mono text-[11px]">Add</span>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          onClick={() => onAdd(option.make())}
          className="inline-flex items-center gap-1 underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Removing a section that has writing in it asks first; an empty one just goes. */
function RemoveSection({ section, onConfirm }: { section: NumberedSection; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const button = (
    <button type="button" className={cn(iconButton, "hover:text-danger")} aria-label="Remove section">
      <Trash size={14} aria-hidden />
    </button>
  );
  if (!hasContent(section)) {
    return (
      <Tip label="Remove section">
        <button
          type="button"
          className={cn(iconButton, "hover:text-danger")}
          aria-label="Remove section"
          onClick={onConfirm}
        >
          <Trash size={14} aria-hidden />
        </button>
      </Tip>
    );
  }
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <Tip label="Remove section">
        <AlertDialog.Trigger asChild>{button}</AlertDialog.Trigger>
      </Tip>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">
            Remove {section.number ? `${section.number} ` : ""}
            {section.title || "this section"}?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            Its text, figures and tables{section.children.length ? ", and its sub-sections," : ""} go with it. This
            can&apos;t be undone.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Keep it</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={onConfirm}>
                Remove
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

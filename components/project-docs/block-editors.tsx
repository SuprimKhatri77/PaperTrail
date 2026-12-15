"use client";

import { ImageSquare, Minus, Plus, TextB, TextItalic, Wrench } from "@phosphor-icons/react";
import { type ClipboardEvent, type KeyboardEvent, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { inputClasses, Textarea } from "@/components/ui/input";
import { tableEdits } from "@/lib/project-docs/edit";
import type { PreviewImages } from "@/lib/project-docs/html";
import { joinBrokenLines, toggleMark } from "@/lib/project-docs/markup";
import type { FigureBlock, ReferencesBlock, TableBlock, TextBlock } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

/*
 * Editors for the blocks inside a section. Each one gets its block and
 * returns a changed copy through onChange; the section editor handles
 * moving and removing them.
 */

const smallButton = "h-7 gap-1 px-2 text-xs";

/** Text with paragraphs, lists, **bold** and *italic* (lib/project-docs/markup.ts). */
export function TextEditor({
  block,
  onChange,
  placeholder,
  label,
}: {
  block: Pick<TextBlock, "text"> & Partial<Pick<TextBlock, "id">>;
  onChange: (text: string) => void;
  placeholder?: string;
  /** Accessible name of the text box. */
  label: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);

  function mark(kind: "**" | "*") {
    const element = area.current;
    if (!element) return;
    const next = toggleMark(element.value, element.selectionStart, element.selectionEnd, kind);
    onChange(next.text);
    // After React writes the new value, keep the same words selected.
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(next.start, next.end);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "b" || key === "i") {
      event.preventDefault();
      mark(key === "b" ? "**" : "*");
    }
  }

  return (
    <div className="group/text grid gap-1">
      <Textarea
        ref={area}
        aria-label={label}
        value={block.text}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder ?? "Type or paste. One line is one paragraph; start a line with \"- \" for a bullet."}
        rows={3}
        className="min-h-20 resize-y text-[13.5px] [field-sizing:content] placeholder:text-ink-faint"
      />
      <div className="flex flex-wrap items-center gap-1 text-ink-muted">
        <Button variant="ghost" className={smallButton} onClick={() => mark("**")} title="Bold (⌘B)" aria-label="Bold">
          <TextB size={14} weight="bold" aria-hidden />
        </Button>
        <Button variant="ghost" className={smallButton} onClick={() => mark("*")} title="Italic (⌘I)" aria-label="Italic">
          <TextItalic size={14} aria-hidden />
        </Button>
        <Button
          variant="ghost"
          className={smallButton}
          onClick={() => onChange(joinBrokenLines(block.text))}
          title="Joins lines that a copy from a PDF broke in the middle of a sentence"
        >
          <Wrench size={14} aria-hidden />
          Fix PDF line breaks
        </Button>
      </div>
    </div>
  );
}

export function ReferencesEditor({ block, onChange }: { block: ReferencesBlock; onChange: (patch: Partial<ReferencesBlock>) => void }) {
  return (
    <Textarea
      aria-label="References"
      value={block.text}
      onChange={(event) => onChange({ text: event.target.value })}
      placeholder={'One source per line, e.g. I. Sommerville, *Software Engineering*, 10th ed. Pearson, 2016.\nThey are numbered [1], [2], … for you.'}
      rows={4}
      className="min-h-24 resize-y text-[13.5px] [field-sizing:content]"
    />
  );
}

export function FigureEditor({
  block,
  label,
  images,
  onChange,
  onPickImage,
}: {
  block: FigureBlock;
  /** "Figure 4.1" */
  label: string;
  images: PreviewImages;
  onChange: (patch: Partial<FigureBlock>) => void;
  /** Stores the file and sets it as this figure's image (throws with a message for the student). */
  onPickImage: (file: File) => Promise<void>;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const image = block.imageId ? images.get(block.imageId) : undefined;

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

  return (
    <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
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
      <div className="grid content-start gap-4">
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
        <label className="grid gap-1.5 text-xs text-ink-muted">
          <span className="flex justify-between">
            <span>Width</span>
            <span className="tabular font-mono">{block.width}% of the text width</span>
          </span>
          <input
            type="range"
            min={20}
            max={100}
            step={5}
            value={block.width}
            onChange={(event) => onChange({ width: Number(event.target.value) })}
            className="accent-ink"
          />
        </label>
        {error ? <p className="text-xs text-danger" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}

export function TableEditor({ block, label, onChange }: { block: TableBlock; label: string; onChange: (patch: Partial<TableBlock>) => void }) {
  const id = useId();
  const rows = block.rows;
  const columns = Math.max(...rows.map((row) => row.length), 1);
  const setRows = (next: string[][]) => onChange({ rows: next });

  function onPaste(event: ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    const text = event.clipboardData.getData("text/plain");
    // Several cells copied from Word, Excel or Sheets: fill the table from here.
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ""))) return;
    event.preventDefault();
    setRows(tableEdits.paste(rows, row, column, text));
  }

  return (
    <div className="grid gap-3">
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
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="group/row">
                {Array.from({ length: columns }, (_, column) => (
                  <td key={column} className="border border-line p-0">
                    <input
                      aria-label={`Row ${rowIndex + 1}, column ${column + 1}${rowIndex === 0 ? " (heading)" : ""}`}
                      value={row[column] ?? ""}
                      onChange={(event) => setRows(tableEdits.setCell(rows, rowIndex, column, event.target.value))}
                      onPaste={(event) => onPaste(event, rowIndex, column)}
                      className={cn(
                        "h-8 w-full min-w-24 bg-transparent px-2 outline-none focus:bg-sunken/70",
                        rowIndex === 0 && "font-semibold",
                      )}
                    />
                  </td>
                ))}
                <td className="w-8 pl-1">
                  <button
                    type="button"
                    aria-label={`Remove row ${rowIndex + 1}`}
                    disabled={rows.length === 1}
                    onClick={() => setRows(tableEdits.removeRow(rows, rowIndex))}
                    className="grid size-6 place-items-center text-ink-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-danger focus-visible:opacity-100 pointer-coarse:opacity-100 disabled:hidden"
                  >
                    <Minus size={12} aria-hidden />
                  </button>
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
        <Button
          variant="ghost"
          className={smallButton}
          disabled={columns === 1}
          onClick={() => setRows(tableEdits.removeColumn(rows, columns - 1))}
        >
          <Minus size={12} aria-hidden /> Last column
        </Button>
        <span className="ml-auto text-[11px] text-ink-muted">The first row is the heading. Paste cells from Excel or Word into any cell.</span>
      </div>
    </div>
  );
}

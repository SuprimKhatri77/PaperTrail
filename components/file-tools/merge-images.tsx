"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { useEffect, useId, useState } from "react";

import {
  DropZone,
  FileThumb,
  move,
  primaryButton,
  Problem,
  Progress,
  ResultBar,
  RowControls,
  sortFiles,
  useObjectUrl,
  Workspace,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { SortableList } from "@/components/file-tools/sortable-list";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { formatBytes, imageAccept } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { mergeImages } from "@/lib/file-tools/image-client";
import type { MergeLayout } from "@/lib/file-tools/layout";
import { imagesToPdf } from "@/lib/file-tools/pdf";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Join 2 to 20 images into one: a row, a column or a grid, as a JPG, PNG or PDF. "ID card front and back" is its own
 * mode: two images, one under the other, on a single A4 page. The order of the list is the order in the result.
 */

type Item = { id: string; file: File };
type Layout = MergeLayout | "id";
type Gap = "0" | "16" | "48";
type Background = "#ffffff" | "#000000" | "transparent";
type Save = "image/jpeg" | "image/png" | "pdf";

const MIN = 2;
const MAX = 20;

let counter = 0;
const newId = () => `m${++counter}`;

export function MergeImagesTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>("row");
  const [gap, setGap] = useState<Gap>("16");
  const [background, setBackground] = useState<Background>("#ffffff");
  const [save, setSave] = useState<Save>("image/jpeg");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Blob | null>(null);
  const [result, setResult] = useState<(Made & { type: Save }) | null>(null);
  const ids = useId();
  const previewUrl = useObjectUrl(preview);

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) add(handed);
    // Only on arrival from another tool.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stale() {
    setResult(null);
    setPreview(null);
  }

  function add(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "image");
    const room = MAX - items.length;
    const taken = kept.slice(0, Math.max(0, room));
    const over =
      kept.length > taken.length
        ? `Up to ${MAX} images can be joined, so ${kept.length - taken.length} were left out.`
        : null;
    setProblem([skipped, over].filter(Boolean).join(" ") || null);
    if (!taken.length) return;
    stale();
    setItems((current) => [...current, ...taken.map((file) => ({ id: newId(), file }))]);
  }

  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      stale();
    };
  }

  const id = layout === "id";
  // Transparent only makes sense in a PNG; elsewhere the sheet is white.
  const transparentOk = save === "image/png" && !id;
  const fill = background === "transparent" && !transparentOk ? "#ffffff" : background;
  const wrongCount = id ? items.length !== 2 : items.length < MIN;

  async function run() {
    const started = performance.now();
    setProblem(null);
    if (wrongCount) return;
    setBusy(true);
    try {
      const files = items.map((item) => item.file);
      if (id) {
        const merged = await mergeImages(files, {
          layout: "column",
          gap: 48,
          background: "#ffffff",
          type: "image/jpeg",
          quality: 0.9,
        });
        const pdf = await imagesToPdf([merged.blob], { page: "a4", orientation: "portrait", marginMm: 20 });
        setPreview(merged.blob);
        setResult({ blob: pdf, name: "id-card-front-back.pdf", type: "pdf" });
      } else if (save === "pdf") {
        const merged = await mergeImages(files, {
          layout: layout as MergeLayout,
          gap: Number(gap),
          background: fill === "transparent" ? "#ffffff" : fill,
          type: "image/jpeg",
          quality: 0.9,
        });
        const pdf = await imagesToPdf([merged.blob], { page: "a4", orientation: "auto", marginMm: 10 });
        setPreview(merged.blob);
        setResult({ blob: pdf, name: "merged.pdf", type: "pdf" });
      } else {
        const merged = await mergeImages(files, {
          layout: layout as MergeLayout,
          gap: Number(gap),
          background: fill,
          type: save,
          quality: 0.9,
        });
        setPreview(merged.blob);
        setResult({ blob: merged.blob, name: save === "image/png" ? "merged.png" : "merged.jpg", type: save });
      }
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : "These images couldn't be joined.");
      stale();
    }
    await unhurried(started);
    setBusy(false);
  }

  if (items.length === 0) {
    return (
      <>
        <DropZone
          accept={imageAccept}
          onFiles={add}
          title="Choose images"
          hint={`JPG, PNG or WebP. Pick ${MIN} to ${MAX}, drop them here, or paste a screenshot.`}
        />
        {problem ? (
          <div className="border-t border-lp-line p-4">
            <Problem>{problem}</Problem>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <Workspace
      main={
        <div className="grid gap-4">
          <Problem>{problem}</Problem>
          {previewUrl ? (
            <div className="grid justify-items-center border border-lp-line bg-paper p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
              <img src={previewUrl} alt="The joined result" className="max-h-[420px] max-w-full object-contain" />
            </div>
          ) : null}
          <SortableList
            items={items}
            name={(item) => item.file.name}
            disabled={busy}
            onMove={(from, to) => {
              stale();
              setItems((current) => move(current, from, to));
            }}
            className="border-y border-lp-line"
            rowClassName="gap-3 border-b border-lp-line py-3 last:border-b-0"
          >
            {(item, index) => (
              <>
                <span className="w-4 shrink-0 text-right font-mono text-[11.5px] text-ink-muted">{index + 1}</span>
                <FileThumb file={item.file} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{item.file.name}</p>
                  <p className="mt-0.5 font-mono text-[12px] text-ink-muted">{formatBytes(item.file.size)}</p>
                </div>
                <RowControls
                  name={item.file.name}
                  disabled={busy}
                  onRemove={() => {
                    stale();
                    setItems((current) => current.filter((row) => row.id !== item.id));
                  }}
                />
              </>
            )}
          </SortableList>
          <DropZone
            accept={imageAccept}
            onFiles={add}
            title="Add images"
            hint={items.length >= MAX ? `${MAX} is the most` : "Add more images"}
            compact
            disabled={busy || items.length >= MAX}
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup<Layout>
            name={`${ids}layout`}
            legend="Layout"
            value={layout}
            onChange={changed(setLayout)}
            options={[
              { value: "row", label: "Side by side" },
              { value: "column", label: "One under another" },
              { value: "grid", label: "Grid" },
              { value: "id", label: "ID card front and back on A4", hint: "Two images on one A4 page, as a PDF" },
            ]}
          />

          {!id ? (
            <>
              <ChoiceGroup<Gap>
                name={`${ids}gap`}
                legend="Gap between images"
                size="sm"
                value={gap}
                onChange={changed(setGap)}
                options={[
                  { value: "0", label: "None" },
                  { value: "16", label: "Small" },
                  { value: "48", label: "Large" },
                ]}
              />
              <ChoiceGroup<Save>
                name={`${ids}save`}
                legend="Save as"
                size="sm"
                value={save}
                onChange={changed(setSave)}
                options={[
                  { value: "image/jpeg", label: "JPG" },
                  { value: "image/png", label: "PNG" },
                  { value: "pdf", label: "PDF" },
                ]}
              />
              <ChoiceGroup<Background>
                name={`${ids}bg`}
                legend="Background"
                size="sm"
                value={fill}
                onChange={changed(setBackground)}
                options={[
                  { value: "#ffffff", label: "White" },
                  { value: "#000000", label: "Black" },
                  ...(transparentOk ? [{ value: "transparent" as const, label: "Transparent" }] : []),
                ]}
              />
            </>
          ) : null}

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <Progress label="Joining" />
            ) : result ? (
              <>
                <Outcome
                  title={result.type === "pdf" ? "Joined into one PDF." : "Joined into one image."}
                  detail={`${result.name} · ${formatBytes(result.blob.size)}`}
                />
                <ResultBar
                  items={[result]}
                  zipName="merged.zip"
                  next={result.type === "pdf" ? ["compress-pdf"] : ["compress-image"]}
                  onReset={() => {
                    setItems([]);
                    stale();
                  }}
                />
              </>
            ) : (
              <>
                {wrongCount ? (
                  <p className="flex items-start gap-1.5 text-[12.5px] text-ink-soft">
                    <WarningCircle size={14} className="mt-0.5 shrink-0" aria-hidden />
                    {id
                      ? `Front and back needs exactly 2 images. You have ${items.length}.`
                      : `Add at least ${MIN} images to join them.`}
                  </p>
                ) : null}
                <button type="button" className={cn(primaryButton, "w-full")} onClick={run} disabled={wrongCount}>
                  {id ? "Make the A4 page" : `Join ${items.length} images`}
                </button>
              </>
            )}
          </div>
        </>
      }
    />
  );
}

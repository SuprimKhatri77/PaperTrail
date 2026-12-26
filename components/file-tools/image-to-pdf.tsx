"use client";

import { useEffect, useId, useState } from "react";

import {
  FileThumb,
  move,
  primaryButton,
  Problem,
  Progress,
  ResultBar,
  RowControls,
  sortFiles,
  Workspace,
  DropZone,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { PdfPreview } from "@/components/file-tools/pdf-preview";
import { SortableList } from "@/components/file-tools/sortable-list";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatBytes, imageAccept } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import type { Orientation, PageFit } from "@/lib/file-tools/layout";
import { imagesToPdf } from "@/lib/file-tools/pdf";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Photos to one PDF: one page per photo, in the order of the list. The page is A4, Letter or the photo's own size.
 */

type Item = { id: string; file: File };

const MAX = 100;

let counter = 0;
const newId = () => `p${++counter}`;

export function ImageToPdfTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [page, setPage] = useState<PageFit>("a4");
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [margin, setMargin] = useState("10");
  const [name, setName] = useState("photos");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<(Made & { pages: number }) | null>(null);
  const ids = useId();

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) add(handed);
    // Only on arrival from another tool.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function add(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "image");
    setProblem(skipped);
    if (!kept.length) return;
    const room = Math.max(MAX - items.length, 0);
    if (kept.length > room) {
      setProblem(`A PDF can have up to ${MAX} pages here, so only the first ${room} photos were added.`);
    }
    const fresh = kept.slice(0, room).map((file) => ({ id: newId(), file }));
    setItems((current) => [...current, ...fresh]);
    setResult(null);
  }

  // Any change of the list or options makes an earlier PDF stale.
  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setResult(null);
    };
  }

  async function run() {
    const started = performance.now();
    setProblem(null);
    setResult(null);
    setBusy({ done: 0, total: items.length });
    try {
      const blob = await imagesToPdf(
        items.map((item) => item.file),
        { page, orientation, marginMm: Number(margin) },
        (done, total) => setBusy({ done, total }),
      );
      const stem =
        name
          .trim()
          .replace(/\.pdf$/i, "")
          .replace(/[\\/:*?"<>|]+/g, "")
          .trim() || "photos";
      setResult({ blob, name: `${stem}.pdf`, pages: items.length });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The PDF couldn't be made.");
    }
    await unhurried(started);
    setBusy(null);
  }

  if (items.length === 0) {
    return (
      <>
        <DropZone
          accept={imageAccept}
          onFiles={add}
          title="Choose photos"
          hint="JPG, PNG or WebP. Photos of pages, a scan from your phone, or a screenshot. Up to 100."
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
          {result ? <PdfPreview blob={result.blob} title="Your PDF" /> : null}
          <SortableList
            items={items}
            name={(item) => item.file.name}
            disabled={Boolean(busy)}
            onMove={(from, to) => {
              setItems((current) => move(current, from, to));
              setResult(null);
            }}
            className="border-y border-lp-line"
            rowClassName="gap-3 border-b border-lp-line py-3 last:border-b-0"
          >
            {(item, index) => (
              <>
                <FileThumb file={item.file} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{item.file.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 font-mono text-[11.5px] text-ink-muted">
                    <span>page {index + 1}</span>
                    <span>{formatBytes(item.file.size)}</span>
                  </p>
                </div>
                <RowControls
                  name={item.file.name}
                  disabled={Boolean(busy)}
                  onRemove={() => {
                    setItems((current) => current.filter((row) => row.id !== item.id));
                    setResult(null);
                  }}
                />
              </>
            )}
          </SortableList>
          <DropZone
            accept={imageAccept}
            onFiles={add}
            title="Add photos"
            hint="Add more photos"
            compact
            disabled={Boolean(busy) || items.length >= MAX}
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup<PageFit>
            name={`${ids}page`}
            legend="Page size"
            value={page}
            onChange={changed(setPage)}
            options={[
              { value: "a4", label: "A4", hint: "The usual for assignments" },
              { value: "letter", label: "Letter" },
              { value: "image", label: "Same as photo", hint: "No white around it" },
            ]}
          />
          {page !== "image" ? (
            <ChoiceGroup<Orientation>
              name={`${ids}orientation`}
              legend="Orientation"
              size="sm"
              value={orientation}
              onChange={changed(setOrientation)}
              options={[
                { value: "auto", label: "Auto" },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
              ]}
            />
          ) : null}
          <ChoiceGroup
            name={`${ids}margin`}
            legend="Margin"
            size="sm"
            value={margin}
            onChange={changed(setMargin)}
            options={[
              { value: "0", label: "None" },
              { value: "10", label: "Small" },
              { value: "20", label: "Large" },
            ]}
          />
          <div>
            <Field label="File name" htmlFor={`${ids}name`} hint="The .pdf is added for you.">
              <Input
                id={`${ids}name`}
                value={name}
                maxLength={80}
                onChange={(event) => changed(setName)(event.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <Progress label="Adding pages" done={busy.done} total={busy.total} />
            ) : result ? (
              <>
                <Outcome
                  title={`Your PDF is ready: ${result.pages} ${result.pages === 1 ? "page" : "pages"}.`}
                  detail={`${formatBytes(result.blob.size)}, one photo to a page.`}
                />
                <ResultBar
                  items={[result]}
                  zipName="photos.zip"
                  next={["compress-pdf", "merge-pdf"]}
                  onReset={() => {
                    setItems([]);
                    setResult(null);
                  }}
                />
              </>
            ) : (
              <button type="button" className={cn(primaryButton, "w-full")} onClick={run}>
                Make PDF from {items.length === 1 ? "1 photo" : `${items.length} photos`}
              </button>
            )}
          </div>
        </>
      }
    />
  );
}

"use client";

import { ArrowRight, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";

import {
  DownloadOne,
  DropZone,
  FileThumb,
  OptionLabel,
  primaryButton,
  Problem,
  Progress,
  ResultBar,
  RowControls,
  SizeChange,
  sortFiles,
  Workspace,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { extFor, fileKind, imageAccept, labelFor, outputName, type ImageType } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { canWriteType, transformImage } from "@/lib/file-tools/image-client";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Turn images into JPG, PNG or WebP, one after another in the worker. JPG has no see-through parts, so the
 * background that fills them is a choice; JPG and WebP take a quality.
 */

type Item = {
  id: string;
  file: File;
  result?: Made;
  error?: string;
};

let counter = 0;
const newId = () => `c${++counter}`;

export function ConvertImageTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [type, setType] = useState<ImageType>("image/jpeg");
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState<"#ffffff" | "#000000">("#ffffff");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [webpNote, setWebpNote] = useState(false);
  const ids = useId();
  const stopRef = useRef(false);
  // The default follows the first batch only: a choice made by hand is kept.
  const pickedRef = useRef(false);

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
    if (!pickedRef.current && items.length === 0 && kept.every((file) => fileKind(file) === "image/jpeg")) {
      setType("image/png");
    }
    const fresh = kept.map((file) => ({ id: newId(), file }));
    setItems((current) => [...current.map(clearResult), ...fresh]);
    setWebpNote(false);
  }

  function changed<T>(set: (value: T) => void, manual = false) {
    return (value: T) => {
      set(value);
      if (manual) pickedRef.current = true;
      setWebpNote(false);
      setItems((current) => current.map(clearResult));
    };
  }

  async function run() {
    const started = performance.now();
    setProblem(null);
    let outType = type;
    if (outType === "image/webp" && !(await canWriteType("image/webp"))) {
      outType = "image/jpeg";
      setWebpNote(true);
    }
    const todo = items.filter((item) => !item.result && !item.error);
    stopRef.current = false;
    setBusy({ done: 0, total: todo.length });
    for (let index = 0; index < todo.length; index++) {
      if (stopRef.current) break;
      const item = todo[index]!;
      try {
        const output = await transformImage(item.file, {
          type: outType,
          quality: quality / 100,
          background: outType === "image/jpeg" ? background : undefined,
        });
        let name = outputName(item.file.name, "", extFor(outType));
        if (name === item.file.name) name = outputName(item.file.name, "converted", extFor(outType));
        const result = { blob: output.blob, name };
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, result, error: undefined } : row)));
      } catch (error) {
        const message = error instanceof Error ? error.message : "This image couldn't be converted.";
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, error: message } : row)));
      }
      setBusy({ done: index + 1, total: todo.length });
    }
    await unhurried(started);
    setBusy(null);
  }

  const done = items.filter((item) => item.result);
  const allDone = items.length > 0 && items.every((item) => item.result || item.error);

  if (items.length === 0) {
    return (
      <>
        <DropZone
          accept={imageAccept}
          onFiles={add}
          title="Choose images"
          hint="JPG, PNG or WebP. Drop them here, or paste a screenshot. Many at once is fine."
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
          <ol className="border-y border-lp-line">
            {items.map((item) => {
              const from = labelFor(fileKind(item.file) ?? "");
              const to = item.result ? labelFor(item.result.blob.type) : null;
              return (
                <li key={item.id} className="flex items-center gap-3 border-b border-lp-line py-3 last:border-b-0">
                  <FileThumb file={item.result?.blob ?? item.file} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] text-ink">{item.result?.name ?? item.file.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-ink-muted">
                        {from}
                        <ArrowRight size={10} aria-hidden />
                        {to ?? labelFor(type)}
                      </span>
                      <SizeChange before={item.file.size} after={item.result?.blob.size} />
                    </p>
                    {item.error ? (
                      <p className="mt-1 flex items-center gap-1 text-[12.5px] text-danger">
                        <WarningCircle size={13} aria-hidden /> {item.error}
                      </p>
                    ) : null}
                  </div>
                  {item.result ? <DownloadOne item={item.result} /> : null}
                  <RowControls
                    name={item.file.name}
                    disabled={Boolean(busy)}
                    onRemove={() => setItems((current) => current.filter((row) => row.id !== item.id))}
                  />
                </li>
              );
            })}
          </ol>
          <DropZone
            accept={imageAccept}
            onFiles={add}
            title="Add images"
            hint="Add more images"
            compact
            disabled={Boolean(busy)}
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup<ImageType>
            name={`${ids}type`}
            legend="Convert to"
            value={type}
            onChange={changed(setType, true)}
            options={[
              { value: "image/jpeg", label: "JPG", hint: "Smallest for photos; no see-through parts" },
              { value: "image/png", label: "PNG", hint: "Sharp edges; keeps see-through parts" },
              { value: "image/webp", label: "WebP", hint: "Small; newer apps" },
            ]}
          />
          {webpNote ? (
            <p className="-mt-3 text-[12.5px] text-ink-muted">This browser can&rsquo;t save WebP, so JPG was used.</p>
          ) : null}

          {type !== "image/png" ? (
            <label className="grid gap-2.5">
              <span className="flex items-baseline justify-between">
                <OptionLabel>Quality</OptionLabel>
                <span className="font-mono text-[12px] text-ink">{quality}%</span>
              </span>
              <input
                type="range"
                min={50}
                max={100}
                step={5}
                value={quality}
                onChange={(event) => changed(setQuality)(Number(event.target.value))}
                className="w-full accent-[var(--color-ink)]"
              />
              <span className="flex justify-between font-mono text-[10.5px] text-ink-muted">
                <span>smaller</span>
                <span>sharper</span>
              </span>
            </label>
          ) : null}

          {type === "image/jpeg" ? (
            <ChoiceGroup<"#ffffff" | "#000000">
              name={`${ids}bg`}
              legend="See-through parts become"
              size="sm"
              value={background}
              onChange={changed(setBackground)}
              options={[
                { value: "#ffffff", label: "White" },
                { value: "#000000", label: "Black" },
              ]}
            />
          ) : null}

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <>
                <Progress label="Converting" done={busy.done} total={busy.total} />
                <button
                  type="button"
                  onClick={() => (stopRef.current = true)}
                  className="justify-self-start font-mono text-[12px] text-ink-muted underline underline-offset-4 hover:text-ink"
                >
                  stop
                </button>
              </>
            ) : allDone && done.length ? (
              <>
                <Outcome
                  title={`${done.length === 1 ? "Converted to" : `${done.length} images converted to`} ${labelFor(done[0]!.result!.blob.type)}.`}
                  before={done.reduce((sum, item) => sum + item.file.size, 0)}
                  after={done.reduce((sum, item) => sum + item.result!.blob.size, 0)}
                />
                <ResultBar
                  items={done.map((item) => item.result!)}
                  zipName="converted-images.zip"
                  next={["compress-image", "image-to-pdf"]}
                  onReset={() => {
                    setItems([]);
                    setWebpNote(false);
                  }}
                />
              </>
            ) : (
              <button
                type="button"
                className={cn(primaryButton, "w-full")}
                onClick={run}
                disabled={items.every((item) => item.error)}
              >
                Convert {items.length === 1 ? "image" : `${items.filter((item) => !item.error).length} images`}
              </button>
            )}
          </div>
        </>
      }
    />
  );
}

function clearResult(item: Item): Item {
  return item.result ? { ...item, result: undefined } : item;
}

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
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  extFor,
  fileKind,
  fitInside,
  imageAccept,
  keepRatio,
  outputName,
  type ImageType,
  type Size,
} from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { canWriteType, readImageSize, transformImage } from "@/lib/file-tools/image-client";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Resize photos to exact pixels, a percent, or a longest side. With several photos and "keep proportions", each
 * keeps its own shape and is fitted inside the width × height. The type stays the same as each photo's own.
 */

type Item = {
  id: string;
  file: File;
  size?: Size;
  result?: Made & { width: number; height: number };
  error?: string;
};

type Mode = "exact" | "percent" | "longest";

const MAX_SIDE = 10000;
const BIG_SIDE = 8000;

let counter = 0;
const newId = () => `r${++counter}`;

const digits = (value: string) => value.replace(/\D/g, "").slice(0, 5);

/** An integer from 1 to 10000, or null. */
function whole(value: string) {
  if (!/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= 1 && number <= MAX_SIDE ? number : null;
}

export function ResizeImageTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("exact");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [proportions, setProportions] = useState(true);
  const [percent, setPercent] = useState(50);
  const [longest, setLongest] = useState("1280");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [webpNote, setWebpNote] = useState(false);
  const ids = useId();
  const stopRef = useRef(false);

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
    const first = items.length === 0;
    const fresh = kept.map((file) => ({ id: newId(), file }));
    setItems((current) => [...current.map(clearResult), ...fresh]);
    setWebpNote(false);
    fresh.forEach((item, index) =>
      readImageSize(item.file).then(
        (size) => {
          setItems((current) => current.map((row) => (row.id === item.id ? { ...row, size } : row)));
          // A single photo starts at its own size, so the first thing to do is change one number.
          if (first && index === 0 && kept.length === 1) {
            setWidth(String(size.width));
            setHeight(String(size.height));
          }
        },
        () =>
          setItems((current) =>
            current.map((row) => (row.id === item.id ? { ...row, error: "This image couldn't be opened." } : row)),
          ),
      ),
    );
  }

  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setWebpNote(false);
      setItems((current) => current.map(clearResult));
    };
  }

  const shape = items.find((item) => item.size)?.size;

  function typeWidth(value: string) {
    changed(setWidth)(value);
    const number = whole(value);
    if (proportions && shape && number) changed(setHeight)(String(keepRatio(shape, { width: number }).height));
  }
  function typeHeight(value: string) {
    changed(setHeight)(value);
    const number = whole(value);
    if (proportions && shape && number) changed(setWidth)(String(keepRatio(shape, { height: number }).width));
  }

  /** The size each photo should become, or a message about what to fix. */
  function planFor(size: Size): Size | string {
    if (mode === "percent") {
      return {
        width: Math.max(1, Math.round((size.width * percent) / 100)),
        height: Math.max(1, Math.round((size.height * percent) / 100)),
      };
    }
    if (mode === "longest") {
      const side = whole(longest);
      if (!side) return `Type a whole number from 1 to ${MAX_SIDE}.`;
      return fitInside(size, { width: side, height: side }, { enlarge: true });
    }
    const w = whole(width);
    const h = whole(height);
    if (!w || !h) return `Type a width and a height, whole numbers from 1 to ${MAX_SIDE}.`;
    return proportions ? fitInside(size, { width: w, height: h }, { enlarge: true }) : { width: w, height: h };
  }

  const planned = items.map((item) => (item.size ? planFor(item.size) : null));
  const message = planned.find((plan): plan is string => typeof plan === "string");
  const tooBig = planned.some(
    (plan) => plan && typeof plan !== "string" && Math.max(plan.width, plan.height) > BIG_SIDE,
  );
  const typedSide = mode === "exact" ? Math.max(whole(width) ?? 0, whole(height) ?? 0) : 0;
  const warnBig = tooBig || typedSide > BIG_SIDE;
  const waiting = items.some((item) => !item.size && !item.error);

  async function run() {
    const started = performance.now();
    setProblem(null);
    if (message) return setProblem(message);
    const todo = items.filter((item) => !item.result && !item.error && item.size);
    stopRef.current = false;
    setBusy({ done: 0, total: todo.length });
    const canWebp = await canWriteType("image/webp");
    for (let index = 0; index < todo.length; index++) {
      if (stopRef.current) break;
      const item = todo[index]!;
      try {
        let type = (fileKind(item.file) ?? "image/jpeg") as ImageType;
        if (type === "image/webp" && !canWebp) {
          type = "image/jpeg";
          setWebpNote(true);
        }
        const size = planFor(item.size!) as Size;
        const output = await transformImage(item.file, { size, type, quality: 0.92 });
        const result = {
          blob: output.blob,
          name: outputName(item.file.name, "resized", extFor(type)),
          width: output.width,
          height: output.height,
        };
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, result, error: undefined } : row)));
      } catch (error) {
        const text = error instanceof Error ? error.message : "This image couldn't be resized.";
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, error: text } : row)));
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
          title="Choose photos"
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
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 border-b border-lp-line py-3 last:border-b-0">
                <FileThumb file={item.result?.blob ?? item.file} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{item.result?.name ?? item.file.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    {item.size ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-ink-muted">
                        {item.size.width}×{item.size.height}
                        {item.result ? (
                          <>
                            <ArrowRight size={10} aria-hidden />
                            <span className="text-ink">
                              {item.result.width}×{item.result.height}
                            </span>
                          </>
                        ) : null}
                      </span>
                    ) : null}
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
            ))}
          </ol>
          <DropZone
            accept={imageAccept}
            onFiles={add}
            title="Add photos"
            hint="Add more photos"
            compact
            disabled={Boolean(busy)}
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup<Mode>
            name={`${ids}mode`}
            legend="Resize by"
            value={mode}
            onChange={changed(setMode)}
            options={[
              { value: "exact", label: "Exact size", hint: "A width and height in pixels" },
              { value: "percent", label: "Percent", hint: "Half the size, double, and so on" },
              { value: "longest", label: "Longest side", hint: "The longer side gets this many pixels" },
            ]}
          />

          {mode === "exact" ? (
            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Width (px)" htmlFor={`${ids}w`}>
                  <Input
                    id={`${ids}w`}
                    inputMode="numeric"
                    value={width}
                    onChange={(event) => typeWidth(digits(event.target.value))}
                  />
                </Field>
                <Field label="Height (px)" htmlFor={`${ids}h`}>
                  <Input
                    id={`${ids}h`}
                    inputMode="numeric"
                    value={height}
                    onChange={(event) => typeHeight(digits(event.target.value))}
                  />
                </Field>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={proportions}
                  onChange={(event) => changed(setProportions)(event.target.checked)}
                  className="size-4 accent-[var(--color-ink)]"
                />
                Keep proportions
              </label>
              {items.length > 1 && proportions ? (
                <p className="-mt-2 text-[12.5px] text-ink-muted">
                  Each photo keeps its own shape and fits inside this width and height.
                </p>
              ) : null}
            </div>
          ) : mode === "percent" ? (
            <label className="grid gap-2.5">
              <span className="flex items-baseline justify-between">
                <OptionLabel>Percent of the original</OptionLabel>
                <span className="font-mono text-[12px] text-ink">{percent}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={200}
                step={5}
                value={percent}
                onChange={(event) => changed(setPercent)(Number(event.target.value))}
                className="w-full accent-[var(--color-ink)]"
              />
              <span className="flex justify-between font-mono text-[10.5px] text-ink-muted">
                <span>10%</span>
                <span>200%</span>
              </span>
            </label>
          ) : (
            <Field label="Longest side (px)" htmlFor={`${ids}long`} hint="For example 1280.">
              <Input
                id={`${ids}long`}
                inputMode="numeric"
                value={longest}
                onChange={(event) => changed(setLongest)(digits(event.target.value))}
              />
            </Field>
          )}

          {warnBig ? (
            <p className="flex items-start gap-1.5 text-[12.5px] text-ink-soft">
              <WarningCircle size={14} className="mt-0.5 shrink-0" aria-hidden />
              Pictures over {BIG_SIDE} pixels on a side can fail on phones.
            </p>
          ) : null}
          {webpNote ? (
            <p className="text-[12.5px] text-ink-muted">This browser can&rsquo;t save WebP, so JPG was used.</p>
          ) : null}

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <>
                <Progress label="Resizing" done={busy.done} total={busy.total} />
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
                  title={
                    done.length === 1
                      ? `Resized to ${done[0]!.result!.width} × ${done[0]!.result!.height} px.`
                      : `${done.length} photos resized.`
                  }
                  before={done.reduce((sum, item) => sum + item.file.size, 0)}
                  after={done.reduce((sum, item) => sum + item.result!.blob.size, 0)}
                />
                <ResultBar
                  items={done.map((item) => item.result!)}
                  zipName="resized-photos.zip"
                  next={["compress-image", "crop-image"]}
                  onReset={() => {
                    setItems([]);
                    setWidth("");
                    setHeight("");
                    setWebpNote(false);
                  }}
                />
              </>
            ) : (
              <>
                {message && !waiting ? <p className="text-[12.5px] text-danger">{message}</p> : null}
                <button
                  type="button"
                  className={cn(primaryButton, "w-full")}
                  onClick={run}
                  disabled={waiting || Boolean(message) || items.every((item) => item.error)}
                >
                  Resize {items.length === 1 ? "photo" : `${items.filter((item) => !item.error).length} photos`}
                </button>
              </>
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

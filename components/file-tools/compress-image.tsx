"use client";

import { ArrowSquareOut, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";

import { Compare } from "@/components/file-tools/compare";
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
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { extFor, formatBytes, imageAccept, outputName, type ImageType } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { canWriteType, compressImage, readImageSize } from "@/lib/file-tools/image-client";
import { formPresets, safeTarget, sizeTargets } from "@/lib/file-tools/presets";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Compress photos to a size (the usual ask: "under 200 KB") or a quality. A form preset fixes the size, the
 * pixels and the type from the form's own rules, with its source linked. Photos are done one after another in the
 * worker; each row shows before → after, and any row opens a before/after comparison.
 */

type Item = {
  id: string;
  file: File;
  size?: { width: number; height: number };
  result?: Made & { width: number; height: number; fits?: boolean; kept?: boolean };
  error?: string;
};

type Goal = "size" | "quality";

let counter = 0;
const newId = () => `f${++counter}`;

const sides = [
  { value: "", label: "Keep" },
  { value: "3000", label: "3000 px" },
  { value: "2000", label: "2000 px" },
  { value: "1600", label: "1600 px" },
  { value: "1200", label: "1200 px" },
  { value: "800", label: "800 px" },
];

export function CompressImageTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [goal, setGoal] = useState<Goal>("size");
  const [target, setTarget] = useState<string>("200");
  const [customKb, setCustomKb] = useState("");
  const [presetId, setPresetId] = useState("");
  const [quality, setQuality] = useState(70);
  const [type, setType] = useState<ImageType>("image/jpeg");
  const [maxSide, setMaxSide] = useState("");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [comparing, setComparing] = useState<string | null>(null);
  const [webpNote, setWebpNote] = useState(false);
  const ids = useId();
  const stopRef = useRef(false);

  const preset = formPresets.find((item) => item.id === presetId) ?? null;

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) add(handed);
    // Only on arrival from another tool.
  }, []);

  function add(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "image");
    setProblem(skipped);
    if (!kept.length) return;
    const fresh = kept.map((file) => ({ id: newId(), file }));
    setItems((current) => [...current.map(clearResult), ...fresh]);
    fresh.forEach((item) =>
      readImageSize(item.file).then(
        (size) => setItems((current) => current.map((row) => (row.id === item.id ? { ...row, size } : row))),
        () =>
          setItems((current) =>
            current.map((row) => (row.id === item.id ? { ...row, error: "This image couldn't be opened." } : row)),
          ),
      ),
    );
  }

  // Any change of options makes earlier results stale: they are cleared so the button reads "Compress" again.
  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setItems((current) => current.map(clearResult));
      setComparing(null);
    };
  }

  const targetBytes =
    goal !== "size"
      ? undefined
      : preset
        ? safeTarget(preset.maxBytes)
        : target === "custom"
          ? Number(customKb) > 0
            ? safeTarget(Number(customKb) * 1024)
            : undefined
          : safeTarget(sizeTargets.find((item) => item.id === target)!.bytes);

  // The limit as the student picked it (targetBytes keeps a small margin under it), for the result's wording.
  const chosenLimit =
    goal !== "size"
      ? undefined
      : preset
        ? preset.maxBytes
        : target === "custom"
          ? Number(customKb) * 1024 || undefined
          : sizeTargets.find((item) => item.id === target)!.bytes;

  async function run() {
    const started = performance.now();
    setProblem(null);
    if (goal === "size" && !targetBytes) return setProblem("Type the size to aim for, in KB.");
    let outType = preset ? preset.type : type;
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
        const output = await compressImage(item.file, {
          type: outType,
          targetBytes,
          quality: goal === "quality" ? quality / 100 : undefined,
          maxSide: preset?.size ? null : maxSide ? Number(maxSide) : null,
          size: preset?.size,
        });
        const result = {
          blob: output.blob,
          // Unchanged, it keeps its own name: a "-compressed" copy that is the same file would mislead.
          name: output.kept ? item.file.name : outputName(item.file.name, "compressed", extFor(outType)),
          width: output.width,
          height: output.height,
          fits: output.fits,
          kept: output.kept,
        };
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, result, error: undefined } : row)));
      } catch (error) {
        const message = error instanceof Error ? error.message : "This image couldn't be compressed.";
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, error: message } : row)));
      }
      setBusy({ done: index + 1, total: todo.length });
    }
    await unhurried(started);
    setBusy(null);
  }

  const done = items.filter((item) => item.result);
  const allDone = items.length > 0 && items.every((item) => item.result || item.error);
  const compared = items.find((item) => item.id === comparing && item.result);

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
          {compared?.result ? (
            <Compare before={compared.file} after={compared.result.blob} label={compared.file.name} />
          ) : null}
          <ol className="border-y border-lp-line">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "flex items-center gap-3 border-b border-lp-line py-3 last:border-b-0",
                  comparing === item.id && "bg-paper/60",
                )}
              >
                <FileThumb file={item.result?.blob ?? item.file} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{item.file.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <SizeChange
                      before={item.file.size}
                      after={item.result?.kept ? undefined : item.result?.blob.size}
                    />
                    {item.size ? (
                      <span className="font-mono text-[11.5px] text-ink-muted">
                        {item.result &&
                        (item.result.width !== item.size.width || item.result.height !== item.size.height)
                          ? `${item.size.width}×${item.size.height} → ${item.result.width}×${item.result.height}`
                          : `${item.size.width}×${item.size.height}`}
                      </span>
                    ) : null}
                  </p>
                  {item.error ? (
                    <p className="mt-1 flex items-center gap-1 text-[12.5px] text-danger">
                      <WarningCircle size={13} aria-hidden /> {item.error}
                    </p>
                  ) : item.result?.kept ? (
                    <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ink-soft">
                      <CheckCircle size={13} className="text-success" aria-hidden />
                      {goal === "size"
                        ? "Already under the size, so it's kept as it was."
                        : "Already as small as this makes it, so it's kept as it was."}
                    </p>
                  ) : item.result?.fits === false ? (
                    <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ink-soft">
                      <WarningCircle size={13} aria-hidden /> Couldn&rsquo;t get under the size; this is the smallest it
                      went.
                    </p>
                  ) : null}
                </div>
                {item.result ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setComparing(comparing === item.id ? null : item.id)}
                      aria-pressed={comparing === item.id}
                      className="hidden font-mono text-[11.5px] text-ink-muted underline decoration-lp-line underline-offset-4 hover:text-ink sm:inline"
                    >
                      {comparing === item.id ? "hide" : "compare"}
                    </button>
                    <DownloadOne item={item.result} />
                  </>
                ) : null}
                <RowControls
                  name={item.file.name}
                  disabled={Boolean(busy)}
                  onRemove={() => {
                    setItems((current) => current.filter((row) => row.id !== item.id));
                    if (comparing === item.id) setComparing(null);
                  }}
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
          <ChoiceGroup<Goal>
            name={`${ids}goal`}
            legend="Aim for"
            value={goal}
            onChange={changed(setGoal)}
            options={[
              { value: "size", label: "A file size", hint: "Under a limit, such as 200 KB" },
              { value: "quality", label: "A quality", hint: "Smaller, sharp enough to read" },
            ]}
          />

          {goal === "size" ? (
            <div className="grid gap-5">
              <div>
                <OptionLabel>For a form</OptionLabel>
                <DropdownSelect
                  label="Form"
                  allLabel="None, I'll pick a size"
                  value={presetId}
                  onValueChange={changed(setPresetId)}
                  options={formPresets.map((item) => ({ value: item.id, label: item.label }))}
                  className="w-full"
                />
                {preset ? (
                  <div className="mt-3 grid gap-1.5 border-l-2 border-lp-line pl-3 text-[12.5px] leading-relaxed text-ink-soft">
                    <p className="font-mono text-[11.5px] text-ink">
                      under {formatBytes(preset.maxBytes)}
                      {preset.size ? ` · ${preset.size.width} × ${preset.size.height} px` : ""} · JPG
                    </p>
                    {preset.note ? <p>{preset.note}</p> : null}
                    <a
                      href={preset.source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-ink-muted underline decoration-lp-line underline-offset-4 hover:text-ink"
                    >
                      From {new URL(preset.source.url).hostname}
                      <ArrowSquareOut size={11} aria-hidden />
                    </a>
                    <p className="text-ink-muted">Rules change: check the form&rsquo;s latest notice too.</p>
                  </div>
                ) : null}
              </div>
              {!preset ? (
                <>
                  <ChoiceGroup
                    name={`${ids}target`}
                    legend="Under"
                    size="sm"
                    value={target}
                    onChange={changed(setTarget)}
                    options={[
                      ...sizeTargets.map((item) => ({ value: item.id as string, label: item.label })),
                      { value: "custom", label: "Other" },
                    ]}
                  />
                  {target === "custom" ? (
                    <Field label="Size in KB" htmlFor={`${ids}kb`} hint="For 1.5 MB, type 1536.">
                      <Input
                        id={`${ids}kb`}
                        inputMode="numeric"
                        value={customKb}
                        onChange={(event) => changed(setCustomKb)(event.target.value.replace(/\D/g, "").slice(0, 6))}
                      />
                    </Field>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : (
            <label className="grid gap-2.5">
              <span className="flex items-baseline justify-between">
                <OptionLabel>Quality</OptionLabel>
                <span className="font-mono text-[12px] text-ink">{quality}%</span>
              </span>
              <input
                type="range"
                min={20}
                max={95}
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
          )}

          {!preset ? (
            <>
              <ChoiceGroup<ImageType>
                name={`${ids}type`}
                legend="Save as"
                value={type}
                onChange={changed(setType)}
                options={[
                  { value: "image/jpeg", label: "JPG", hint: "Every form takes it" },
                  { value: "image/webp", label: "WebP", hint: "Smallest; not every form" },
                  { value: "image/png", label: "PNG", hint: "Only fewer pixels" },
                ]}
              />
              {webpNote ? (
                <p className="-mt-3 text-[12.5px] text-ink-muted">
                  This browser can&rsquo;t save WebP, so JPG was used.
                </p>
              ) : null}
              <div>
                <OptionLabel>Longest side</OptionLabel>
                <DropdownSelect
                  label="Pixels"
                  allLabel="Keep"
                  value={maxSide}
                  onValueChange={changed(setMaxSide)}
                  options={sides.filter((item) => item.value)}
                  className="w-full"
                />
              </div>
            </>
          ) : null}

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <>
                <Progress label="Compressing" done={busy.done} total={busy.total} />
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
                <CompressOutcome items={done} limit={goal === "size" ? chosenLimit : undefined} />
                <ResultBar
                  items={done.map((item) => item.result!)}
                  zipName="compressed-photos.zip"
                  next={["image-to-pdf", "merge-images", "crop-image"]}
                  onReset={() => {
                    setItems([]);
                    setComparing(null);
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
                Compress {items.length === 1 ? "photo" : `${items.filter((item) => !item.error).length} photos`}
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

/** Says what compressing did: how much smaller, or that a photo was already small enough and kept. */
function CompressOutcome({ items, limit }: { items: Item[]; limit?: number }) {
  const before = items.reduce((sum, item) => sum + item.file.size, 0);
  const after = items.reduce((sum, item) => sum + item.result!.blob.size, 0);
  const one = items.length === 1;
  const kept = items.filter((item) => item.result!.kept).length;
  const missed = items.filter((item) => item.result!.fits === false).length;
  const percent = Math.round((1 - after / before) * 100);

  const title =
    kept === items.length
      ? one
        ? "It was already small enough, so it’s kept as it was."
        : "They were already small enough, so they’re kept as they were."
      : after < before
        ? `${one ? "Your photo is" : `${items.length} photos are`} ${percent}% smaller.`
        : `${one ? "It" : "They"} came out bigger than before.`;

  const notes = [
    after >= before && kept < items.length
      ? items[0]!.result!.blob.type === "image/png"
        ? "PNG keeps every pixel, so photos grow. Save as JPG or WebP to shrink them."
        : "Try a lower quality, or aim for a size instead."
      : null,
    limit && missed === 0 ? `${one ? "It’s" : "Each is"} under ${formatBytes(limit)}, ready for the form.` : null,
    kept && kept < items.length
      ? `${kept} ${kept === 1 ? "was" : "were"} already small enough and kept as ${kept === 1 ? "it was" : "they were"}.`
      : null,
    missed
      ? one
        ? "It couldn’t get under the size, so this is as small as it went."
        : `${missed} couldn’t get under the size; those are as small as they went.`
      : null,
  ].filter(Boolean);

  // Kept as they were, two equal bars would say nothing.
  const changed = kept < items.length;
  return (
    <Outcome
      title={title}
      before={changed ? before : undefined}
      after={changed ? after : undefined}
      detail={notes.length ? notes.join(" ") : undefined}
    />
  );
}

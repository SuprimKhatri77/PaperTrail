"use client";

import { ArrowClockwise, ArrowCounterClockwise, ArrowSquareOut } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import {
  DropZone,
  FileThumb,
  IconButton,
  OptionLabel,
  primaryButton,
  Problem,
  Progress,
  ResultBar,
  sortFiles,
  useObjectUrl,
  Workspace,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { ChoiceGroup } from "@/components/ui/choice-group";
import {
  fitAspect,
  moveCrop,
  resizeCrop,
  toSourceRect,
  turnedSize,
  type Handle,
  type Turn,
} from "@/lib/file-tools/crop";
import {
  extFor,
  fileKind,
  formatBytes,
  imageAccept,
  outputName,
  type ImageType,
  type Size,
} from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { canWriteType, readImageSize, transformImage } from "@/lib/file-tools/image-client";
import type { Rect } from "@/lib/file-tools/layout";
import { formPresets } from "@/lib/file-tools/presets";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Crop and turn one photo. The box is drawn over the turned picture; drag inside it to move it, drag a corner or
 * edge to resize, or use the arrow keys (Shift for bigger steps). A fixed shape keeps the box's proportions.
 * The crop happens on the original's pixels (toSourceRect), so nothing is lost to a preview's size.
 */

type Shape = { id: string; label: string; ratio: number | null; size?: Size; hint?: string; source?: string };

const ioe = formPresets.find((preset) => preset.id === "ioe-photo")!;

const shapes: Shape[] = [
  { id: "free", label: "Free", ratio: null },
  { id: "square", label: "Square", ratio: 1 },
  { id: "4:3", label: "4 : 3", ratio: 4 / 3 },
  { id: "3:4", label: "3 : 4", ratio: 3 / 4 },
  { id: "16:9", label: "16 : 9", ratio: 16 / 9 },
  { id: "photo", label: "35 × 45 mm photo", ratio: 35 / 45 },
  {
    id: "ioe",
    label: "IOE entrance photo",
    ratio: ioe.size!.width / ioe.size!.height,
    size: ioe.size,
    hint: `Saved at ${ioe.size!.width} × ${ioe.size!.height} px, JPG`,
    source: ioe.source.url,
  },
];

const handles: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const handlePlace: Record<Handle, string> = {
  nw: "-top-1.5 -left-1.5 cursor-nwse-resize",
  n: "-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize",
  ne: "-top-1.5 -right-1.5 cursor-nesw-resize",
  e: "top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize",
  se: "-right-1.5 -bottom-1.5 cursor-nwse-resize",
  s: "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize",
  sw: "-bottom-1.5 -left-1.5 cursor-nesw-resize",
  w: "top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize",
};

export function CropImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [turn, setTurn] = useState<Turn>(0);
  const [shapeId, setShapeId] = useState("free");
  const [crop, setCrop] = useState<Rect | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Made & { width: number; height: number }) | null>(null);
  const ids = useId();

  const shape = shapes.find((item) => item.id === shapeId)!;
  const bounds = natural ? turnedSize(natural, turn) : null;

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) open(handed);
    // Only on arrival from another tool.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function open(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "image");
    setProblem(kept.length > 1 ? "One photo at a time here: the first one is open." : skipped);
    const next = kept[0];
    if (!next) return;
    setFile(next);
    setNatural(null);
    setTurn(0);
    setResult(null);
    readImageSize(next).then(
      (size) => {
        setNatural(size);
        setCrop(fitAspect(size, shape.ratio, shape.ratio ? 1 : 0.9));
      },
      () => setProblem("This image couldn't be opened."),
    );
  }

  function changeShape(id: string) {
    setShapeId(id);
    setResult(null);
    const next = shapes.find((item) => item.id === id)!;
    if (bounds) setCrop(fitAspect(bounds, next.ratio, next.ratio ? 1 : 0.9));
  }

  function rotate(by: 90 | -90) {
    if (!natural) return;
    const next = ((((turn + by) % 360) + 360) % 360) as Turn;
    setTurn(next);
    setResult(null);
    setCrop(fitAspect(turnedSize(natural, next), shape.ratio, shape.ratio ? 1 : 0.9));
  }

  async function save() {
    const started = performance.now();
    if (!file || !natural || !crop) return;
    setBusy(true);
    setProblem(null);
    try {
      const kind = fileKind(file);
      let type: ImageType = shape.size
        ? "image/jpeg"
        : kind && kind !== "application/pdf" && kind !== "heic"
          ? kind
          : "image/jpeg";
      if (type === "image/webp" && !(await canWriteType("image/webp"))) type = "image/jpeg";
      const output = await transformImage(file, {
        crop: toSourceRect(crop, turn, natural),
        rotate: turn,
        size: shape.size,
        type,
        quality: 0.92,
      });
      setResult({
        blob: output.blob,
        name: outputName(file.name, "cropped", extFor(type)),
        width: output.width,
        height: output.height,
      });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The photo couldn't be cropped.");
    } finally {
      await unhurried(started);
      setBusy(false);
    }
  }

  if (!file) {
    return (
      <>
        <DropZone
          accept={imageAccept}
          multiple={false}
          onFiles={open}
          title="Choose a photo"
          hint="JPG, PNG or WebP. Drop it here, or paste a screenshot."
        />
        {problem ? (
          <div className="border-t border-lp-line p-4">
            <Problem>{problem}</Problem>
          </div>
        ) : null}
      </>
    );
  }

  const outSize =
    crop && bounds ? (shape.size ?? { width: Math.round(crop.width), height: Math.round(crop.height) }) : null;

  return (
    <Workspace
      main={
        <div className="grid gap-4">
          <Problem>{problem}</Problem>
          {result ? (
            <ResultPreview result={result} />
          ) : natural && bounds && crop ? (
            <Stage
              file={file}
              natural={natural}
              turn={turn}
              bounds={bounds}
              crop={crop}
              ratio={shape.ratio}
              onChange={(next) => {
                setCrop(next);
                setResult(null);
              }}
            />
          ) : (
            <div className="aspect-[4/3] animate-pulse border border-lp-line bg-paper" />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <FileThumb file={file} className="size-10" />
              <div className="min-w-0">
                <p className="truncate text-[13.5px] text-ink">{file.name}</p>
                <p className="font-mono text-[11.5px] text-ink-muted">
                  {formatBytes(file.size)}
                  {natural ? ` · ${natural.width}×${natural.height}` : ""}
                </p>
              </div>
            </div>
            {!result ? (
              <div className="flex items-center gap-1">
                <IconButton label="Turn left" onClick={() => rotate(-90)} disabled={!natural}>
                  <ArrowCounterClockwise size={16} />
                </IconButton>
                <IconButton label="Turn right" onClick={() => rotate(90)} disabled={!natural}>
                  <ArrowClockwise size={16} />
                </IconButton>
              </div>
            ) : null}
          </div>
          <DropZone
            accept={imageAccept}
            multiple={false}
            onFiles={open}
            title="Another photo"
            hint="Crop a different photo"
            compact
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup
            name={`${ids}shape`}
            legend="Shape"
            size="sm"
            value={shapeId}
            onChange={changeShape}
            options={shapes.map((item) => ({ value: item.id, label: item.label }))}
          />
          {shape.hint ? (
            <div className="-mt-2 grid gap-1 border-l-2 border-lp-line pl-3 text-[12.5px] text-ink-soft">
              <p className="font-mono text-[11.5px] text-ink">{shape.hint}</p>
              {shape.source ? (
                <a
                  href={shape.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-ink-muted underline decoration-lp-line underline-offset-4 hover:text-ink"
                >
                  From {new URL(shape.source).hostname}
                  <ArrowSquareOut size={11} aria-hidden />
                </a>
              ) : null}
            </div>
          ) : null}
          {outSize ? (
            <div>
              <OptionLabel>Comes out at</OptionLabel>
              <p className="font-mono text-[13px] text-ink">
                {outSize.width} × {outSize.height} px
              </p>
            </div>
          ) : null}

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <Progress label="Cropping" />
            ) : result ? (
              <>
                <Outcome
                  title={`Cropped to ${result.width} × ${result.height} px.`}
                  detail={formatBytes(result.blob.size)}
                />
                <ResultBar
                  items={[result]}
                  zipName="cropped.zip"
                  next={["compress-image", "image-to-pdf", "resize-image"]}
                  onReset={() => setResult(null)}
                  resetLabel="Crop again"
                />
              </>
            ) : (
              <button type="button" className={cn(primaryButton, "w-full")} onClick={save} disabled={!crop}>
                Crop photo
              </button>
            )}
          </div>
        </>
      }
    />
  );
}

function ResultPreview({ result }: { result: Made }) {
  const url = useObjectUrl(result.blob);
  return (
    <div className="grid place-items-center border border-lp-line bg-paper p-3 lp-hatch">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local object URL
        <img
          src={url}
          alt="The cropped photo"
          className="max-h-[60vh] max-w-full object-contain animate-[rise_380ms_var(--ease-out)]"
        />
      ) : null}
    </div>
  );
}

/** The picture with the crop box over it. All positions are in picture pixels, scaled to the screen here. */
function Stage({
  file,
  natural,
  turn,
  bounds,
  crop,
  ratio,
  onChange,
}: {
  file: File;
  natural: Size;
  turn: Turn;
  bounds: Size;
  crop: Rect;
  ratio: number | null;
  onChange: (crop: Rect) => void;
}) {
  const url = useObjectUrl(file);
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const drag = useRef<{ handle: Handle | "move"; x: number; y: number; start: Rect } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // As wide as the column, but never taller than most of the screen.
  const maxHeight = typeof window === "undefined" ? 600 : Math.max(280, window.innerHeight * 0.62);
  const scale = width ? Math.min(width / bounds.width, maxHeight / bounds.height) : 0;
  const shown = { width: bounds.width * scale, height: bounds.height * scale };
  const turned = turn === 90 || turn === 270;

  /** A drag starts on the box (move) or on a handle; which one is in the element's data-handle. */
  function onDown(event: PointerEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const handle = (event.currentTarget.dataset.handle ?? "move") as Handle | "move";
    drag.current = { handle, x: event.clientX, y: event.clientY, start: crop };
    setDragging(true);
  }

  function onMove(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || !scale) return;
    const dx = (event.clientX - current.x) / scale;
    const dy = (event.clientY - current.y) / scale;
    onChange(
      current.handle === "move"
        ? moveCrop(current.start, dx, dy, bounds)
        : resizeCrop(current.start, current.handle, dx, dy, bounds, ratio),
    );
  }

  function end() {
    drag.current = null;
    setDragging(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = (event.shiftKey ? 0.05 : 0.01) * Math.max(bounds.width, bounds.height);
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const by = moves[event.key];
    if (!by) return;
    event.preventDefault();
    onChange(moveCrop(crop, by[0], by[1], bounds));
  }

  return (
    <div ref={frame} className="lp-hatch grid place-items-center border border-lp-line bg-paper p-3">
      {scale && url ? (
        <div
          className="relative touch-none overflow-hidden select-none"
          style={{ width: shown.width, height: shown.height }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
          <img
            src={url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute top-1/2 left-1/2 max-w-none transition-transform duration-300 ease-out motion-reduce:transition-none"
            style={{
              width: (turned ? shown.height : shown.width) || undefined,
              height: (turned ? shown.width : shown.height) || undefined,
              transform: `translate(-50%, -50%) rotate(${turn}deg)`,
            }}
          />
          <div
            role="slider"
            tabIndex={0}
            aria-label="Crop area: drag to move, or use the arrow keys"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((crop.x / Math.max(1, bounds.width - crop.width)) * 100) || 0}
            aria-valuetext={`${Math.round(crop.width)} by ${Math.round(crop.height)} pixels, from ${Math.round(crop.x)}, ${Math.round(crop.y)}`}
            onKeyDown={onKeyDown}
            data-handle="move"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={end}
            onPointerCancel={end}
            className="absolute cursor-move outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{
              left: crop.x * scale,
              top: crop.y * scale,
              width: crop.width * scale,
              height: crop.height * scale,
              boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
            }}
          >
            <span aria-hidden className="pointer-events-none absolute inset-0 border border-white/90" />
            {/* Thirds, while dragging: the usual guide for placing a face or a page. */}
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-200",
                "bg-[linear-gradient(to_right,transparent_33.2%,rgb(255_255_255/0.45)_33.3%,transparent_33.5%,transparent_66.5%,rgb(255_255_255/0.45)_66.6%,transparent_66.8%),linear-gradient(to_bottom,transparent_33.2%,rgb(255_255_255/0.45)_33.3%,transparent_33.5%,transparent_66.5%,rgb(255_255_255/0.45)_66.6%,transparent_66.8%)]",
                dragging ? "opacity-100" : "opacity-0",
              )}
            />
            {handles.map((handle) => (
              <span
                key={handle}
                aria-hidden
                data-handle={handle}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={end}
                onPointerCancel={end}
                // A 12 px mark with a 32 px touch area around it.
                className={cn(
                  "absolute size-3 border border-ink/60 bg-white before:absolute before:-inset-2.5 before:content-['']",
                  handlePlace[handle],
                )}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="aspect-[4/3] w-full" />
      )}
      <span className="sr-only">
        Picture {natural.width} by {natural.height}
      </span>
    </div>
  );
}

import { limitLongSide, type ImageType, type Size } from "./files";
import { planMerge, searchTarget, type MergeLayout } from "./layout";

/*
 * The drawing behind the image tools. It runs in a Web Worker (image.worker.ts) with OffscreenCanvas, so a 12 MP
 * phone photo encoded seven times doesn't freeze the page; where workers can't draw (older Safari), the same code
 * runs on the page with a <canvas>. createImageBitmap turns phone photos upright from their EXIF orientation.
 */

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(width: number, height: number): { canvas: AnyCanvas; context: Context } {
  const canvas: AnyCanvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d") as Context | null;
  if (!context) throw new Error("This browser can't draw images.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

function release(canvas: AnyCanvas) {
  // Safari keeps a canvas's memory until it is resized to nothing; phones run out after a few big photos.
  canvas.width = 0;
  canvas.height = 0;
}

async function encode(canvas: AnyCanvas, type: ImageType, quality: number): Promise<Blob> {
  const blob =
    "convertToBlob" in canvas
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error("The image couldn't be saved.");
  return blob;
}

/** WebP can't be written by Safari (it hands back PNG): such a browser gets JPEG instead, and the tool says so. */
export async function canWrite(type: ImageType) {
  if (type !== "image/webp") return true;
  const { canvas } = makeCanvas(2, 2);
  const blob = await encode(canvas, type, 0.8);
  release(canvas);
  return blob.type === type;
}

export async function decode(source: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(source, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This file couldn't be opened as an image.");
  }
}

/** Fill for a format without transparency, so see-through parts don't turn black. */
function needsBackground(type: ImageType) {
  return type === "image/jpeg";
}

export type Crop = { x: number; y: number; width: number; height: number };

export type TransformInput = {
  /** In the upright image's pixels; none keeps the whole picture. */
  crop?: Crop;
  /** Clockwise quarter turns, after cropping. */
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  /** The output size; none keeps the (cropped, turned) size. */
  size?: Size;
  type: ImageType;
  quality: number;
  background?: string;
};

export type Output = {
  blob: Blob;
  width: number;
  height: number;
  quality?: number;
  fits?: boolean;
  /** The original came back unchanged: it was already small enough, or redrawing it only made it bigger. */
  kept?: boolean;
  /** Milliseconds each step took, sent with a slow job's report (image-client.ts) to show where the time went. */
  steps?: { decode: number; draw: number; encode: number };
};

/** Crop, turn, flip and resize in one draw, then encode: behind resize, crop and convert. */
export async function transform(source: Blob, input: TransformInput): Promise<Output> {
  const started = performance.now();
  const bitmap = await decode(source);
  const decoded = performance.now();
  try {
    const crop = input.crop ?? { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    const turned = input.rotate === 90 || input.rotate === 270;
    const natural = turned ? { width: crop.height, height: crop.width } : { width: crop.width, height: crop.height };
    const size = input.size ?? natural;
    const { canvas, context } = makeCanvas(size.width, size.height);
    if (needsBackground(input.type)) {
      context.fillStyle = input.background ?? "#ffffff";
      context.fillRect(0, 0, size.width, size.height);
    }
    context.translate(size.width / 2, size.height / 2);
    context.rotate(((input.rotate ?? 0) * Math.PI) / 180);
    if (input.flip) context.scale(-1, 1);
    const drawW = turned ? size.height : size.width;
    const drawH = turned ? size.width : size.height;
    context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, -drawW / 2, -drawH / 2, drawW, drawH);
    const drawn = performance.now();
    const blob = await encode(canvas, input.type, input.quality);
    release(canvas);
    const steps = {
      decode: Math.round(decoded - started),
      draw: Math.round(drawn - decoded),
      encode: Math.round(performance.now() - drawn),
    };
    return { blob, width: size.width, height: size.height, steps };
  } finally {
    bitmap.close();
  }
}

export type CompressInput = {
  type: ImageType;
  /** Aim for at most this many bytes, or */
  targetBytes?: number;
  /** a fixed quality (0–1). */
  quality?: number;
  /** Longest side in pixels, or none to keep the size. */
  maxSide?: number | null;
  /** Exact pixel size a form asks for (a preset); wins over maxSide. Filled from the centre, never stretched. */
  size?: Size;
  background?: string;
};

/** Compress to a byte target (searchTarget) or a fixed quality, optionally fewer pixels. */
export async function compress(source: Blob, input: CompressInput): Promise<Output> {
  const bitmap = await decode(source);
  try {
    const natural = input.size ?? limitLongSide({ width: bitmap.width, height: bitmap.height }, input.maxSide ?? null);
    const draw = async (size: Size, quality: number) => {
      const { canvas, context } = makeCanvas(size.width, size.height);
      if (needsBackground(input.type)) {
        context.fillStyle = input.background ?? "#ffffff";
        context.fillRect(0, 0, size.width, size.height);
      }
      if (input.size) {
        // A form's exact size has its own shape: fill it from the photo's centre (like a passport photo booth)
        // instead of squashing the photo. The page says so, and Crop image picks the part by hand.
        const scale = Math.max(size.width / bitmap.width, size.height / bitmap.height);
        const w = size.width / scale;
        const h = size.height / scale;
        context.drawImage(bitmap, (bitmap.width - w) / 2, (bitmap.height - h) / 2, w, h, 0, 0, size.width, size.height);
      } else {
        context.drawImage(bitmap, 0, 0, size.width, size.height);
      }
      const blob = await encode(canvas, input.type, quality);
      release(canvas);
      return { blob, bytes: blob.size };
    };

    const original = { width: bitmap.width, height: bitmap.height };
    const sameShape = natural.width === original.width && natural.height === original.height;
    // A compressor never hands back a bigger file: when the photo keeps its type and size, and redrawing it doesn't
    // make it smaller (or it's under the target already), the original is the answer.
    const keepOriginal = (blob?: Blob): Output | null =>
      sameShape && source.type === input.type && (!blob || blob.size >= source.size)
        ? { blob: source, ...original, fits: true, kept: true }
        : null;

    if (!input.targetBytes) {
      const quality = input.quality ?? 0.8;
      const { blob } = await draw(natural, quality);
      return keepOriginal(blob) ?? { blob, width: natural.width, height: natural.height, quality };
    }
    if (source.size <= input.targetBytes) {
      const kept = keepOriginal();
      if (kept) return kept;
    }
    const found = await searchTarget({
      natural,
      // An exact form size is kept unless even the lowest quality can't reach the target.
      maxSide: null,
      target: input.targetBytes,
      lossy: input.type !== "image/png",
      encode: draw,
    });
    return (
      keepOriginal(found.result.blob) ?? {
        blob: found.result.blob,
        width: found.size.width,
        height: found.size.height,
        quality: found.quality,
        fits: found.fits,
      }
    );
  } finally {
    bitmap.close();
  }
}

export type MergeInput = {
  layout: MergeLayout;
  gap: number;
  background: string;
  type: ImageType;
  quality: number;
  maxSide?: number;
};

/** Several images joined into one (planMerge says where each goes). */
export async function merge(sources: Blob[], input: MergeInput): Promise<Output> {
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const source of sources) bitmaps.push(await decode(source));
    const plan = planMerge(
      bitmaps.map((bitmap) => ({ width: bitmap.width, height: bitmap.height })),
      input.layout,
      input.gap,
      input.maxSide,
    );
    const { canvas, context } = makeCanvas(plan.width, plan.height);
    if (input.type === "image/jpeg" || input.background !== "transparent") {
      context.fillStyle = input.background === "transparent" ? "#ffffff" : input.background;
      context.fillRect(0, 0, plan.width, plan.height);
    }
    plan.rects.forEach((rect, index) => context.drawImage(bitmaps[index]!, rect.x, rect.y, rect.width, rect.height));
    const blob = await encode(canvas, input.type, input.quality);
    release(canvas);
    return { blob, width: plan.width, height: plan.height };
  } finally {
    bitmaps.forEach((bitmap) => bitmap.close());
  }
}

export type ImageJob =
  | { op: "transform"; source: Blob; input: TransformInput }
  | { op: "compress"; source: Blob; input: CompressInput }
  | { op: "merge"; sources: Blob[]; input: MergeInput }
  | { op: "canWrite"; type: ImageType };

export async function run(job: ImageJob): Promise<Output | boolean> {
  switch (job.op) {
    case "transform":
      return transform(job.source, job.input);
    case "compress":
      return compress(job.source, job.input);
    case "merge":
      return merge(job.sources, job.input);
    case "canWrite":
      return canWrite(job.type);
  }
}

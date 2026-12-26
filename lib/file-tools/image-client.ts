"use client";

import type { ImageType } from "./files";
import type { CompressInput, ImageJob, MergeInput, Output, TransformInput } from "./image-ops";

/*
 * The page's side of the image tools: jobs go to one shared worker (image.worker.ts) when the browser can draw
 * there (OffscreenCanvas with a 2D context), else run on the page. Either way the same code in image-ops.ts does the
 * work, and nothing leaves the device.
 */

type Pending = { resolve: (value: Output | boolean) => void; reject: (error: Error) => void };

let worker: Worker | null | undefined;
let nextId = 1;
const pending = new Map<number, Pending>();

function workerCanDraw() {
  try {
    return (
      typeof Worker !== "undefined" &&
      typeof OffscreenCanvas !== "undefined" &&
      Boolean(new OffscreenCanvas(1, 1).getContext("2d"))
    );
  } catch {
    return false;
  }
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (!workerCanDraw()) return (worker = null);
  try {
    worker = new Worker(new URL("./image.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return (worker = null);
  }
  worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: Output | boolean; error?: string }>) => {
    const entry = pending.get(event.data.id);
    if (!entry) return;
    pending.delete(event.data.id);
    if (event.data.ok) entry.resolve(event.data.result!);
    else entry.reject(new Error(event.data.error ?? "The image couldn't be processed."));
  };
  worker.onerror = () => {
    // A worker that failed to start (blocked script, old browser): finish what's waiting on the page instead.
    const waiting = [...pending.values()];
    pending.clear();
    worker?.terminate();
    worker = null;
    waiting.forEach((entry) => entry.reject(new Error("retry-on-page")));
  };
  return worker;
}

async function runJob(job: ImageJob): Promise<Output | boolean> {
  const target = getWorker();
  if (target) {
    try {
      return await new Promise<Output | boolean>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        target.postMessage({ id, job });
      });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "retry-on-page") throw error;
    }
  }
  const { run } = await import("./image-ops");
  return run(job);
}

export function transformImage(source: Blob, input: TransformInput) {
  return runJob({ op: "transform", source, input }) as Promise<Output>;
}

export function compressImage(source: Blob, input: CompressInput) {
  return runJob({ op: "compress", source, input }) as Promise<Output>;
}

export function mergeImages(sources: Blob[], input: MergeInput) {
  return runJob({ op: "merge", sources, input }) as Promise<Output>;
}

const writable = new Map<ImageType, Promise<boolean>>();

/** Whether this browser can write `type` (Safari can't write WebP). Asked once per type. */
export function canWriteType(type: ImageType) {
  let answer = writable.get(type);
  if (!answer) {
    answer = (runJob({ op: "canWrite", type }) as Promise<boolean>).catch(() => false);
    writable.set(type, answer);
  }
  return answer;
}

/** The picture's upright size, without decoding it on the page twice: an <img> reads EXIF orientation too. */
export function readImageSize(file: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file couldn't be opened as an image."));
    };
    image.src = url;
  });
}

"use client";

import type { ImageType } from "./files";
import { reportError } from "@/lib/report-error";

import type { CompressInput, ImageJob, MergeInput, Output, TransformInput } from "./image-ops";

/*
 * The page's side of the image tools: jobs go to one shared worker (image.worker.ts) when the browser can draw
 * there (OffscreenCanvas with a 2D context), else run on the page. Either way the same code in image-ops.ts does the
 * work, and nothing leaves the device.
 */

type Pending = { resolve: (value: Output | boolean) => void; reject: (error: Error) => void };

let worker: Worker | null | undefined;
let nextId = 1;
/** Workers given up on so far: a job that waited out a stall was reported as one, not again as slow. */
let stalls = 0;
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

/**
 * iPhones and iPads (every browser there is Safari underneath): the worker took the job and never answered. Sentry
 * HERNEHORAA-K, iOS 18.7, cropping a 314 KB screenshot: the 22 s limit ran out and the page did it instead. The
 * cause inside Safari is unknown, so these run on the page from the start. Workaround, labelled: remove it once a
 * Safari release is shown to answer from the worker.
 */
export function workerHangsHere({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator) {
  // iPadOS asks for desktop sites as a Mac; only the touch screen gives it away.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (!workerCanDraw() || workerHangsHere()) return (worker = null);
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

/** The bytes a job reads, to give a big photo longer before the worker counts as stuck. */
function jobBytes(job: ImageJob) {
  if (job.op === "merge") return job.sources.reduce((sum, source) => sum + source.size, 0);
  if (job.op === "canWrite") return 0;
  return job.source.size;
}

/**
 * How long a job may go unanswered: 20 s, plus 5 s a megabyte. A worker that never answers (one stalled job left
 * "Adding pages 0 of 3" spinning on production, with no error anywhere, and couldn't be reproduced) is replaced and
 * the job done on the page, and the stall is reported so its cause can be found.
 */
function jobLimitMs(job: ImageJob) {
  return 20_000 + (jobBytes(job) / 1_000_000) * 5_000;
}

/**
 * Gives up on the worker: what's waiting on it is finished on the page, and so is every later job of this visit. A
 * browser whose worker hung once hangs again (an iPhone did, job after job), and each hang costs the whole time limit.
 */
function dropWorker(reason: string, job: ImageJob) {
  stalls++;
  const waiting = [...pending.values()];
  pending.clear();
  worker?.terminate();
  worker = null;
  waiting.forEach((entry) => entry.reject(new Error("retry-on-page")));
  const source = job.op === "merge" ? job.sources[0] : job.op === "canWrite" ? undefined : job.source;
  // The details in the message too: Sentry keeps an error's message but not a plain-object `cause`.
  const said = [
    `Image worker ${reason}`,
    job.op,
    source ? `${source.type} ${Math.round(source.size / 1024)} KB` : null,
    waiting.length > 1 ? `${waiting.length} jobs waiting` : null,
  ];
  reportError(
    Object.assign(new Error(said.filter(Boolean).join("; ")), {
      name: "ImageWorkerStall",
      cause: { op: job.op, type: source?.type, bytes: jobBytes(job), waiting: waiting.length },
    }),
  );
}

/**
 * A job past this many milliseconds is reported (ImageJobSlow) with its steps' times and where it ran. A 314 KB
 * iPhone screenshot took 5–10 s to crop on an iPhone, but under a second in desktop Safari and Chrome, so the cause
 * can only be seen from real phones.
 */
const slowJobMs = 3_000;

async function runJob(job: ImageJob): Promise<Output | boolean> {
  const started = performance.now();
  const stallsBefore = stalls;
  const result = await runSomewhere(job);
  const took = performance.now() - started;
  if (took > slowJobMs && job.op !== "canWrite" && stalls === stallsBefore) {
    const source = job.op === "merge" ? job.sources[0] : job.source;
    const output = typeof result === "boolean" ? undefined : result;
    const steps = output?.steps;
    // All in the message too: Sentry keeps an error's message but not a plain-object `cause`.
    const said = [
      `Image ${job.op} took ${(took / 1000).toFixed(1)} s on the ${worker ? "worker" : "page"}`,
      steps ? `decode ${steps.decode} ms, draw ${steps.draw} ms, encode ${steps.encode} ms` : null,
      source ? `${source.type} ${Math.round(source.size / 1024)} KB` : null,
      output
        ? `to ${output.blob.type} ${output.width}×${output.height} ${Math.round(output.blob.size / 1024)} KB`
        : null,
    ];
    reportError(
      Object.assign(new Error(said.filter(Boolean).join("; ")), {
        name: "ImageJobSlow",
        cause: {
          op: job.op,
          type: source?.type,
          bytes: jobBytes(job),
          out: output && {
            type: output.blob.type,
            bytes: output.blob.size,
            width: output.width,
            height: output.height,
          },
          steps,
          ms: Math.round(took),
          where: worker ? "worker" : "page",
        },
      }),
    );
  }
  return result;
}

async function runSomewhere(job: ImageJob): Promise<Output | boolean> {
  const target = getWorker();
  if (target) {
    try {
      return await new Promise<Output | boolean>((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => {
          if (pending.has(id)) dropWorker(`gave no answer in ${Math.round(jobLimitMs(job) / 1000)} s`, job);
        }, jobLimitMs(job));
        pending.set(id, {
          resolve: (value) => {
            clearTimeout(timer);
            resolve(value);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        });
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

import { afterAll, beforeAll, describe, expect, jest, mock, test } from "bun:test";

/*
 * A worker that takes a job and never answers (no error, no reply) must not leave a tool spinning: after the time
 * limit the job is done on the page, the stall is reported, and the next job gets a fresh worker.
 */

const reported: unknown[] = [];
const onPage: string[] = [];
const workers: SilentWorker[] = [];

class SilentWorker {
  onmessage: unknown = null;
  onerror: unknown = null;
  terminated = false;
  posted = 0;
  last: { id: number } | null = null;
  constructor() {
    workers.push(this);
  }
  postMessage(message: { id: number }) {
    this.posted++;
    this.last = message;
  }
  terminate() {
    this.terminated = true;
  }
}

mock.module("@/lib/report-error", () => ({ reportError: (error: unknown) => reported.push(error) }));
mock.module("./image-ops", () => ({
  run: async (job: { op: string }) => {
    onPage.push(job.op);
    return { blob: new Blob(["done"]), width: 1, height: 1 };
  },
}));

const globals = globalThis as Record<string, unknown>;
const saved = { Worker: globals.Worker, OffscreenCanvas: globals.OffscreenCanvas };

beforeAll(() => {
  globals.Worker = SilentWorker;
  globals.OffscreenCanvas = class {
    getContext() {
      return {};
    }
  };
});
afterAll(() => {
  globals.Worker = saved.Worker;
  globals.OffscreenCanvas = saved.OffscreenCanvas;
});

describe("a worker that never answers", () => {
  test("the job is finished on the page after its time limit, reported, and the worker replaced", async () => {
    const { transformImage } = await import("./image-client");
    jest.useFakeTimers();
    try {
      const photo = new Blob([new Uint8Array(7_000)], { type: "image/png" });
      let settled = false;
      const job = transformImage(photo, { type: "image/jpeg", quality: 0.85, size: undefined }).then((out) => {
        settled = true;
        return out;
      });
      expect(workers).toHaveLength(1);
      expect(workers[0]!.posted).toBe(1);

      // Still waiting just before the limit (20 s for a small photo)...
      jest.advanceTimersByTime(19_900);
      await Promise.resolve();
      expect(settled).toBe(false);

      // ...then given up on: done on the page instead.
      jest.advanceTimersByTime(200);
      const out = await job;
      expect(out.width).toBe(1);
      expect(onPage).toEqual(["transform"]);
      expect(workers[0]!.terminated).toBe(true);
      expect(reported).toHaveLength(1);
      expect((reported[0] as Error).name).toBe("ImageWorkerStall");

      // The next job starts a fresh worker rather than the stuck one.
      void transformImage(photo, { type: "image/jpeg", quality: 0.85, size: undefined });
      expect(workers).toHaveLength(2);
      expect(workers[1]!.posted).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("a slow job", () => {
  test("one over 3 s is reported with its steps' times; a quick one isn't", async () => {
    const { transformImage } = await import("./image-client");
    jest.useFakeTimers();
    try {
      const photo = new Blob([new Uint8Array(314_000)], { type: "image/png" });
      const answer = (worker: SilentWorker, steps: { decode: number; draw: number; encode: number }) =>
        (worker.onmessage as (event: { data: unknown }) => void)({
          data: {
            id: worker.last!.id,
            ok: true,
            result: { blob: new Blob(["x"], { type: "image/png" }), width: 1206, height: 1647, steps },
          },
        });
      const before = reported.length;

      const quick = transformImage(photo, { type: "image/png", quality: 0.92 });
      const worker = workers.at(-1)!;
      jest.advanceTimersByTime(1_000);
      answer(worker, { decode: 300, draw: 10, encode: 600 });
      await quick;
      expect(reported).toHaveLength(before);

      const slow = transformImage(photo, { type: "image/png", quality: 0.92 });
      jest.advanceTimersByTime(6_000);
      answer(worker, { decode: 400, draw: 20, encode: 5_500 });
      await slow;
      expect(reported).toHaveLength(before + 1);
      const error = reported.at(-1) as Error;
      expect(error.name).toBe("ImageJobSlow");
      expect(error.message).toContain("took 6.0 s on the worker");
      expect(error.message).toContain("decode 400 ms, draw 20 ms, encode 5500 ms");
      expect(error.message).toContain("image/png 307 KB; to image/png 1206×1647");
    } finally {
      jest.useRealTimers();
    }
  });
});

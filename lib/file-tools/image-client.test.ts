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
  constructor() {
    workers.push(this);
  }
  postMessage() {
    this.posted++;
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

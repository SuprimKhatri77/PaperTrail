/// <reference lib="webworker" />
import { run, type ImageJob } from "./image-ops";

/* The image tools' worker: one job at a time per message, answered with the same id (image-client.ts). */

type Message = { id: number; job: ImageJob };

self.onmessage = async (event: MessageEvent<Message>) => {
  const { id, job } = event.data;
  try {
    const result = await run(job);
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : "The image couldn't be processed.",
    });
  }
};

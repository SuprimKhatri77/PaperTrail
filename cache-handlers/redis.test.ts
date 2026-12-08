import { describe, expect, test } from "bun:test";

import { createRedisCacheHandler } from "./redis.mjs";

class FakeRedis {
  strings = new Map<string, string>();
  hashes = new Map<string, Record<string, string>>();
  async get(key: string) {
    return this.strings.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.strings.set(key, value);
    return "OK";
  }
  async hgetall(key: string) {
    return this.hashes.get(key) ?? null;
  }
  async hset(key: string, values: Record<string, string>) {
    this.hashes.set(key, { ...this.hashes.get(key), ...values });
    return Object.keys(values).length;
  }
}

function entry(text: string, tags: string[], timestamp: number) {
  return {
    value: new Response(text).body as ReadableStream<Uint8Array>,
    tags,
    stale: 300,
    timestamp,
    expire: 3600,
    revalidate: 900,
  };
}

async function read(stream: ReadableStream<Uint8Array>) {
  return new Response(stream).text();
}

describe("redis cache handler", () => {
  test("stores an entry and serves it back on every read", async () => {
    const clock = 1_000;
    const handler = createRedisCacheHandler(new FakeRedis(), { now: () => clock });
    await handler.set("k", Promise.resolve(entry("hello", ["catalog"], clock)));

    const first = await handler.get("k", []);
    const second = await handler.get("k", []);
    expect(await read(first!.value)).toBe("hello");
    expect(await read(second!.value)).toBe("hello");
    expect(first!.revalidate).toBe(900);
  });

  test("a tag expired after the entry was written makes it a miss", async () => {
    let clock = 1_000;
    const handler = createRedisCacheHandler(new FakeRedis(), { now: () => clock });
    await handler.set("k", Promise.resolve(entry("v", ["catalog"], clock)));
    clock = 2_000;
    await handler.updateTags(["catalog"]);
    expect(await handler.get("k", [])).toBeUndefined();
    expect(await handler.getExpiration(["catalog", "other"])).toBe(2_000);
  });

  test("a stale tag serves the entry but asks for revalidation", async () => {
    let clock = 1_000;
    const handler = createRedisCacheHandler(new FakeRedis(), { now: () => clock });
    await handler.set("k", Promise.resolve(entry("v", ["catalog"], clock)));
    clock = 2_000;
    await handler.updateTags(["catalog"], { expire: 60 });
    const hit = await handler.get("k", []);
    expect(hit?.revalidate).toBe(-1);
  });

  test("another instance learns about invalidations through refreshTags", async () => {
    let clock = 1_000;
    const redis = new FakeRedis();
    const writer = createRedisCacheHandler(redis, { now: () => clock });
    const reader = createRedisCacheHandler(redis, { now: () => clock });

    await reader.set("k", Promise.resolve(entry("v", ["catalog"], clock)));
    clock = 5_000;
    await writer.updateTags(["catalog"]);

    await reader.refreshTags();
    expect(await reader.get("k", [])).toBeUndefined();
  });

  test("entries that are not cacheable are not stored", async () => {
    const redis = new FakeRedis();
    const handler = createRedisCacheHandler(redis);
    await handler.set("k", Promise.resolve({ ...entry("v", [], Date.now()), expire: 0 }));
    expect(redis.strings.size).toBe(0);
  });

  test("without Redis every read misses and nothing throws", async () => {
    const handler = createRedisCacheHandler(null);
    await handler.set("k", Promise.resolve(entry("v", [], Date.now())));
    await handler.refreshTags();
    await handler.updateTags(["catalog"]);
    expect(await handler.get("k", [])).toBeUndefined();
  });
});

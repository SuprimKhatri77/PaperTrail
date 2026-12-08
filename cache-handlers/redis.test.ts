import { describe, expect, test } from "bun:test";

import { createRedisCacheHandler, createRestClient } from "./redis.mjs";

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

describe("rest client", () => {
  function fakeFetch(result: unknown, status = 200) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(status === 200 ? { result } : { error: "ERR bad" }), {
        status,
      });
    }) as unknown as typeof globalThis.fetch;
    return { calls, getFetch: () => fetch };
  }

  test("sends each command as a JSON array with the token", async () => {
    const { calls, getFetch } = fakeFetch("OK");
    await createRestClient("https://redis.test", "secret", getFetch).set("k", "v", { ex: 60 });
    expect(calls[0]?.url).toBe("https://redis.test");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(["SET", "k", "v", "EX", 60]);
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });

  test("hset flattens the fields", async () => {
    const { calls, getFetch } = fakeFetch(2);
    await createRestClient("https://redis.test", "t", getFetch).hset("h", { a: "1", b: "2" });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(["HSET", "h", "a", "1", "b", "2"]);
  });

  test("hgetall folds the flat reply into a record, empty into null", async () => {
    const client = createRestClient("https://redis.test", "t", fakeFetch(["a", "1", "b", "2"]).getFetch);
    expect(await client.hgetall("h")).toEqual({ a: "1", b: "2" });
    const empty = createRestClient("https://redis.test", "t", fakeFetch([]).getFetch);
    expect(await empty.hgetall("h")).toBeNull();
  });

  test("get returns null for a missing key", async () => {
    const client = createRestClient("https://redis.test", "t", fakeFetch(null).getFetch);
    expect(await client.get("k")).toBeNull();
  });

  test("an error reply throws", async () => {
    const client = createRestClient("https://redis.test", "t", fakeFetch(null, 400).getFetch);
    expect(client.get("k")).rejects.toThrow("Redis GET failed: ERR bad");
  });
});

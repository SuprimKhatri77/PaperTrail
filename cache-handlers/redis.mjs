// @ts-check
/**
 * Cache handler for `'use cache: remote'`, backed by Upstash Redis (REST).
 *
 * Next.js loads this file at runtime without bundling, so it is plain ESM.
 * The contract is documented in
 * node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheHandlers.md
 *
 * Storage layout
 *   pt:cache:<cacheKey>  JSON { value: base64, tags, stale, timestamp, expire, revalidate }
 *   pt:tags              hash  tag -> JSON { stale?: ms, expired?: ms }
 *
 * Tag invalidations are written to Redis and mirrored locally. Other
 * instances pick them up in refreshTags(), throttled to one read per
 * TAG_REFRESH_INTERVAL_MS so each request does not pay a round trip.
 */
const ENTRY_PREFIX = "pt:cache:";
const TAGS_KEY = "pt:tags";
const MAX_TTL_SECONDS = 30 * 24 * 60 * 60;
const TAG_REFRESH_INTERVAL_MS = 1000;

/**
 * @typedef {import("next/cache").CacheEntry} CacheEntry
 * @typedef {import("next/cache").CacheHandler} CacheHandler
 * @typedef {{ stale?: number, expired?: number }} TagState
 * @typedef {Omit<CacheEntry, "value"> & { value: string }} StoredEntry
 * @typedef {{
 *   get(key: string): Promise<string | null>,
 *   set(key: string, value: string, options: { ex: number }): Promise<unknown>,
 *   hgetall(key: string): Promise<Record<string, unknown> | null>,
 *   hset(key: string, values: Record<string, string>): Promise<unknown>,
 * }} RedisLike
 */

/** @param {Uint8Array} bytes */
function streamFromBytes(bytes) {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

/** @param {unknown} raw @returns {TagState} */
function parseTagState(raw) {
  if (raw && typeof raw === "object") return /** @type {TagState} */ (raw);
  if (typeof raw !== "string") return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * @param {RedisLike | null} redis  null disables remote storage (every read misses)
 * @param {{ now?: () => number, debug?: boolean }} [options]
 * @returns {CacheHandler}
 */
export function createRedisCacheHandler(redis, options = {}) {
  const now = options.now ?? (() => Date.now());
  const debug = options.debug
    ? (/** @type {unknown[]} */ ...args) => console.debug("[redis-cache]", ...args)
    : () => {};

  /** @type {Map<string, TagState>} */
  const tags = new Map();
  /** @type {Map<string, Promise<void>>} */
  const pendingSets = new Map();
  let lastTagRefresh = 0;

  /** @param {string[]} entryTags @param {number} timestamp */
  function tagsExpired(entryTags, timestamp) {
    const current = now();
    return entryTags.some((tag) => {
      const expired = tags.get(tag)?.expired;
      return typeof expired === "number" && expired <= current && expired > timestamp;
    });
  }

  /** @param {string[]} entryTags @param {number} timestamp */
  function tagsStale(entryTags, timestamp) {
    return entryTags.some((tag) => (tags.get(tag)?.stale ?? 0) > timestamp);
  }

  return {
    async get(cacheKey) {
      if (!redis) return undefined;
      const pending = pendingSets.get(cacheKey);
      if (pending) await pending;

      try {
        const raw = await redis.get(ENTRY_PREFIX + cacheKey);
        if (!raw) return undefined;

        /** @type {StoredEntry} */
        const stored = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (stored.expire < 0) return undefined;
        if (tagsExpired(stored.tags, stored.timestamp)) {
          debug("get", cacheKey, "expired tag");
          return undefined;
        }

        const revalidate = tagsStale(stored.tags, stored.timestamp) ? -1 : stored.revalidate;
        debug("get", cacheKey, revalidate === -1 ? "stale" : "hit");
        return {
          ...stored,
          revalidate,
          value: streamFromBytes(Buffer.from(stored.value, "base64")),
        };
      } catch (error) {
        console.error("[redis-cache] get failed", error);
        return undefined;
      }
    },

    async set(cacheKey, pendingEntry) {
      /** @type {() => void} */
      let resolvePending = () => {};
      pendingSets.set(cacheKey, new Promise((resolve) => (resolvePending = resolve)));

      try {
        const entry = await pendingEntry;
        // Consume the stream even when not storing, so nothing holds onto it.
        const bytes = new Uint8Array(await new Response(entry.value).arrayBuffer());
        if (!redis || entry.expire <= 0) return;

        const ttl = Math.min(Math.ceil(entry.expire), MAX_TTL_SECONDS);
        /** @type {StoredEntry} */
        const stored = {
          tags: entry.tags,
          stale: entry.stale,
          timestamp: entry.timestamp,
          expire: entry.expire,
          revalidate: entry.revalidate,
          value: Buffer.from(bytes).toString("base64"),
        };
        await redis.set(ENTRY_PREFIX + cacheKey, JSON.stringify(stored), { ex: ttl });
        debug("set", cacheKey, `${bytes.byteLength} bytes, ttl ${ttl}s`);
      } catch (error) {
        // An interrupted render or a Redis failure: drop the entry.
        console.error("[redis-cache] set failed", error);
      } finally {
        resolvePending();
        pendingSets.delete(cacheKey);
      }
    },

    async refreshTags() {
      if (!redis) return;
      const current = now();
      if (current - lastTagRefresh < TAG_REFRESH_INTERVAL_MS) return;
      lastTagRefresh = current;
      try {
        const all = (await redis.hgetall(TAGS_KEY)) ?? {};
        for (const [tag, raw] of Object.entries(all)) {
          tags.set(tag, parseTagState(raw));
        }
      } catch (error) {
        console.error("[redis-cache] refreshTags failed", error);
      }
    },

    async getExpiration(requestedTags) {
      let latest = 0;
      for (const tag of requestedTags) {
        latest = Math.max(latest, tags.get(tag)?.expired ?? 0);
      }
      return latest;
    },

    async updateTags(updatedTags, durations) {
      const current = now();
      /** @type {Record<string, string>} */
      const writes = {};
      for (const tag of updatedTags) {
        const state = { ...tags.get(tag) };
        if (durations) {
          state.stale = current;
          if (durations.expire !== undefined) state.expired = current + durations.expire * 1000;
        } else {
          state.expired = current;
        }
        tags.set(tag, state);
        writes[tag] = JSON.stringify(state);
      }
      debug("updateTags", updatedTags);
      if (!redis || updatedTags.length === 0) return;
      try {
        await redis.hset(TAGS_KEY, writes);
      } catch (error) {
        console.error("[redis-cache] updateTags failed", error);
      }
    },
  };
}

/**
 * Next patches the global fetch, and while a page is prerendered the patched
 * fetch never resolves uncached requests. The handler is called inside that
 * render, so it must use the original fetch or every remote cache read during
 * `next build` hangs until the page times out. @upstash/redis always calls the
 * global fetch, hence this small client for the four commands used here.
 *
 * @returns {typeof fetch}
 */
function unpatchedFetch() {
  const current = /** @type {typeof fetch & { _nextOriginalFetch?: typeof fetch }} */ (
    globalThis.fetch
  );
  return current._nextOriginalFetch ?? current;
}

/**
 * Minimal Upstash REST client (https://upstash.com/docs/redis/features/restapi).
 *
 * @param {string} url
 * @param {string} token
 * @param {() => typeof fetch} [getFetch]
 * @returns {RedisLike}
 */
export function createRestClient(url, token, getFetch = unpatchedFetch) {
  /** @param {(string | number)[]} command */
  async function call(command) {
    const response = await getFetch()(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
    });
    const body = /** @type {{ result?: unknown, error?: string }} */ (
      await response.json().catch(() => ({}))
    );
    if (!response.ok || body.error) {
      throw new Error(`Redis ${command[0]} failed: ${body.error ?? response.status}`);
    }
    return body.result;
  }

  return {
    async get(key) {
      const result = await call(["GET", key]);
      return typeof result === "string" ? result : null;
    },
    set(key, value, { ex }) {
      return call(["SET", key, value, "EX", ex]);
    },
    async hgetall(key) {
      const flat = await call(["HGETALL", key]);
      if (!Array.isArray(flat) || flat.length === 0) return null;
      /** @type {Record<string, unknown>} */
      const record = {};
      for (let i = 0; i + 1 < flat.length; i += 2) record[String(flat[i])] = flat[i + 1];
      return record;
    },
    hset(key, values) {
      return call(["HSET", key, ...Object.entries(values).flat()]);
    },
  };
}

function createClientFromEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.warn("[redis-cache] UPSTASH_REDIS_REST_URL/TOKEN not set; remote cache disabled");
    return null;
  }
  return createRestClient(url, token);
}

export default createRedisCacheHandler(createClientFromEnv(), {
  debug: Boolean(process.env.PT_DEBUG_CACHE),
});

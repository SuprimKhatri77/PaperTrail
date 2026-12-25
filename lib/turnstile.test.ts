import { afterEach, describe, expect, test } from "bun:test";

import { passesTurnstile } from "./turnstile";

const keys = { site: "site", secret: "secret" };

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function answer(body: unknown, status = 200) {
  const calls: { url: string; body: string }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: String(init.body) });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

describe("passesTurnstile", () => {
  test("passes without keys, without asking Cloudflare", async () => {
    const calls = answer({ success: false });
    expect(await passesTurnstile(undefined, null, {})).toBe(true);
    expect(await passesTurnstile(undefined, null, { site: "site" })).toBe(true);
    expect(calls).toHaveLength(0);
  });

  test("redeems the token with the secret and the visitor's address", async () => {
    const calls = answer({ success: true });
    expect(await passesTurnstile("token", "203.0.113.7", keys)).toBe(true);
    expect(calls[0].url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(new URLSearchParams(calls[0].body).get("secret")).toBe("secret");
    expect(new URLSearchParams(calls[0].body).get("response")).toBe("token");
    expect(new URLSearchParams(calls[0].body).get("remoteip")).toBe("203.0.113.7");
  });

  test("refuses a missing, oversized or failed token, and fails closed if Cloudflare errs", async () => {
    const calls = answer({ success: false, "error-codes": ["timeout-or-duplicate"] });
    expect(await passesTurnstile(undefined, null, keys)).toBe(false);
    expect(await passesTurnstile("x".repeat(2049), null, keys)).toBe(false);
    expect(calls).toHaveLength(0);
    expect(await passesTurnstile("used", null, keys)).toBe(false);
    answer({}, 500);
    expect(await passesTurnstile("token", null, keys)).toBe(false);
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await passesTurnstile("token", null, keys)).toBe(false);
  });
});

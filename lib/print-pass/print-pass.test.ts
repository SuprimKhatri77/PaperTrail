import { beforeAll, describe, expect, test } from "bun:test";
import { sign } from "node:crypto";

import { printPassKeys } from "./keys";
import { printPassMessage } from "./message";

const secret = "test-secret-that-is-at-least-32-characters";
const identity = JSON.stringify(["pu-bca", "hernehoraa", ["ram#1"]]);
const keys = printPassKeys(secret);

function signFor(nonce: string, forIdentity = identity, privateKey = keys.privateKey) {
  return sign("sha256", Buffer.from(printPassMessage(nonce, forIdentity)), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
}

// The browser half reads window.crypto and the built-in key when it first loads.
let client: typeof import("./client");
beforeAll(async () => {
  Object.assign(globalThis, { window: globalThis });
  process.env.NEXT_PUBLIC_PRINT_PASS_KEY = keys.publicKey;
  client = await import("./client");
});

describe("print passes", () => {
  test("the same secret always gives the same key, another secret another", () => {
    expect(printPassKeys(secret).publicKey).toBe(keys.publicKey);
    expect(printPassKeys(`${secret}!`).publicKey).not.toBe(keys.publicKey);
    expect(Buffer.from(keys.publicKey, "base64url")).toHaveLength(65);
  });

  test("a pass the server signed for this print and report checks out, once", async () => {
    const nonce = client.newPrintNonce();
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    const pass = { nonce, signature: signFor(nonce), identity };
    expect(await client.checkPrintPass(pass)).toBe(true);
    // The same pass again: its print is gone.
    expect(await client.checkPrintPass(pass)).toBe(false);
  });

  test("no pass, a made-up one, or one for another report, print or key doesn't", async () => {
    expect(await client.checkPrintPass(undefined)).toBe(false);

    let nonce = client.newPrintNonce();
    expect(await client.checkPrintPass({ nonce, signature: "", identity })).toBe(false);

    nonce = client.newPrintNonce();
    const otherReport = JSON.stringify(["pu-bca", "someone else's report", ["hari#2"]]);
    expect(await client.checkPrintPass({ nonce, signature: signFor(nonce, identity), identity: otherReport })).toBe(
      false,
    );

    // A pass from an earlier print, replayed for a new one.
    const earlier = client.newPrintNonce();
    const earlierPass = signFor(earlier);
    nonce = client.newPrintNonce();
    expect(await client.checkPrintPass({ nonce: earlier, signature: earlierPass, identity })).toBe(false);
    expect(await client.checkPrintPass({ nonce, signature: earlierPass, identity })).toBe(false);

    nonce = client.newPrintNonce();
    const otherKey = printPassKeys(`${secret}?`).privateKey;
    expect(await client.checkPrintPass({ nonce, signature: signFor(nonce, identity, otherKey), identity })).toBe(false);
  });
});

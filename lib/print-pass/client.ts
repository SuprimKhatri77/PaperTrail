import { printPassMessage } from "./message";

/*
 * The browser's half of the print pass: a clean print (paged-preview's print()) needs a pass the server signed
 * after checking the code (server.ts), so faking the unlock answer (replacing fetch) no longer prints clean.
 *
 * Workaround, labelled (card f6c9d02e): the browser still decides, so this raises the bar rather than closing the
 * hole. A pasted script can't forge a pass, nor reuse one (each print has its own number, and a pass names the
 * report), but someone stepping through the site's code in the debugger can still skip the check.
 *
 * The browser functions it relies on are taken when this module first runs, which is at page load
 * (instrumentation-client.ts imports it), before anything typed into the console could replace them. The one-time
 * number is hex from a fixed table and kept in a plain variable, for the same reason.
 */

const browserCrypto = typeof window === "undefined" ? undefined : window.crypto;
// Missing outside a secure context (http on a LAN address): clean prints are refused there.
const subtle = browserCrypto?.subtle;
const verify = subtle?.verify.bind(subtle);
const importKey = subtle?.importKey.bind(subtle);
const randomValues = browserCrypto?.getRandomValues.bind(browserCrypto);
const encoder = typeof TextEncoder === "undefined" ? undefined : new TextEncoder();
const encode = encoder && TextEncoder.prototype.encode.bind(encoder);
const hexDigits = "0123456789abcdef";

/** The server's public key, built in at build time (next.config.ts); empty when the build had no secret. */
const publicKey = process.env.NEXT_PUBLIC_PRINT_PASS_KEY ?? "";
let key: Promise<CryptoKey | null> | undefined;

/** The number of the print waiting for its pass: one at a time, and each is checked once. */
let pending: string | null = null;

function bytesOf(base64url: string) {
  try {
    const binary = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** A fresh one-time number for the next clean print, sent with the code (the unlock request). */
export function newPrintNonce() {
  if (!randomValues) return "";
  const bytes = randomValues(new Uint8Array(16));
  let nonce = "";
  for (const byte of bytes) nonce += hexDigits[byte >> 4]! + hexDigits[byte & 15]!;
  pending = nonce;
  return nonce;
}

export type PrintPass = { nonce: string; signature: string; identity: string };

/** Whether the server signed this pass for the print waiting on `nonce` and this report's identity. */
export async function checkPrintPass(pass: PrintPass | undefined) {
  const expected = pending;
  pending = null;
  if (!pass || !expected || pass.nonce !== expected || !verify || !importKey || !encode) return false;
  key ??= (async () => {
    const raw = bytesOf(publicKey);
    if (!raw || raw.length !== 65) return null;
    return importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]).catch(() => null);
  })();
  const verifyKey = await key;
  const signature = bytesOf(pass.signature);
  if (!verifyKey || !signature || signature.length !== 64) return false;
  return verify(
    { name: "ECDSA", hash: "SHA-256" },
    verifyKey,
    signature,
    encode(printPassMessage(expected, pass.identity)),
  ).catch(() => false);
}

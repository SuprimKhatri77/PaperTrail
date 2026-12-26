import "server-only";

import { sign, type KeyObject } from "node:crypto";

import { env } from "@/lib/env";
import { printPassKeys } from "./keys";
import { printPassMessage } from "./message";

let privateKey: KeyObject | undefined;

/**
 * A pass for one clean print (client.ts checks it): the signature over the browser's number and the report's
 * identity, base64url. Given only after the code was checked and the download counted.
 */
export function signPrintPass(nonce: string, identity: string) {
  privateKey ??= printPassKeys(env.BETTER_AUTH_SECRET).privateKey;
  // r and s side by side (64 bytes), the form WebCrypto's verify takes.
  const signature = sign("sha256", Buffer.from(printPassMessage(nonce, identity)), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return signature.toString("base64url");
}

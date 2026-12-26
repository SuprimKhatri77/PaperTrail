import { createECDH, createPrivateKey, hkdfSync, type KeyObject } from "node:crypto";

/*
 * The print pass's key pair (ECDSA P-256), worked out from BETTER_AUTH_SECRET so there is no new secret to set:
 * the server signs with the private half (server.ts), and the public half is built into the site's code at build
 * time (next.config.ts) for the browser to check with (client.ts). Neither half gives the secret away: the private
 * scalar comes out of HKDF, and the public point can't be turned back into it.
 *
 * No "server-only" here: next.config.ts imports this outside Next's bundler. Never import it into browser code.
 */

/** Builds a pair for a secret; the same secret always gives the same pair. */
export function printPassKeys(secret: string): { privateKey: KeyObject; publicKey: string } {
  // A scalar must be below the curve's order; a 32-byte HKDF output is above it about once in 2^32 tries.
  for (let attempt = 0; attempt < 8; attempt++) {
    const scalar = Buffer.from(hkdfSync("sha256", secret, "hernehoraa", `print-pass/${attempt}`, 32));
    const ecdh = createECDH("prime256v1");
    try {
      ecdh.setPrivateKey(scalar);
    } catch {
      continue;
    }
    // Uncompressed point: 0x04, x (32 bytes), y (32 bytes). The browser imports it as "raw".
    const point = ecdh.getPublicKey();
    const privateKey = createPrivateKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: point.subarray(1, 33).toString("base64url"),
        y: point.subarray(33).toString("base64url"),
        d: scalar.toString("base64url"),
      },
    });
    return { privateKey, publicKey: point.toString("base64url") };
  }
  throw new Error("No print pass key for this secret");
}

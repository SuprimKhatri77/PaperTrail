import { createHmac, randomInt } from "node:crypto";

/*
 * The codes students type: "HH-" and 12 characters in groups of four, from Crockford's base32 (no I, L, O or U, so
 * nothing reads as another letter). 60 random bits: guessing one is hopeless with the attempt limits in
 * lib/codes/limits.ts. Typing is forgiving: case, spaces, dashes, the "HH" prefix and the look-alikes O→0 and I/L→1
 * don't matter.
 */

const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const length = 12;

/** A new random code, formatted, e.g. "HH-7K3F-9QX2-M4TD". */
export function generateCode() {
  let raw = "";
  for (let i = 0; i < length; i++) raw += alphabet[randomInt(alphabet.length)];
  return formatCode(raw);
}

/** The 12 characters of a code as typed, or null when it can't be one. */
export function normalizeCode(input: string) {
  let raw = input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (raw.length === length + 2 && raw.startsWith("HH")) raw = raw.slice(2);
  if (raw.length !== length) return null;
  for (const character of raw) if (!alphabet.includes(character)) return null;
  return raw;
}

export function formatCode(raw: string) {
  return `HH-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/**
 * What the database keeps: a keyed hash of the normalized code. `secret` is BETTER_AUTH_SECRET (as for the visitor
 * hashes); changing it would make every code unreadable.
 */
export function hashCode(raw: string, secret: string) {
  return createHmac("sha256", secret).update(`access-code:${raw}`).digest("base64url");
}

/** A device's or a project's identity, hashed the same way under its own label. */
export function keyedHash(label: string, value: string, secret: string) {
  return createHmac("sha256", secret).update(`${label}:${value}`).digest("base64url");
}

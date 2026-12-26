/**
 * What a print pass signs: the browser's one-time number for this print and the report's identity
 * (lib/codes/identity.ts). Never sent anywhere: the server and the browser each build it from what they know, so a
 * pass is good only for the print that asked for it, and only for the report the code was checked against.
 */
export function printPassMessage(nonce: string, identity: string) {
  return `hernehoraa-print-pass:1:${nonce}:${identity}`;
}

/** 16 random bytes as hex (client.ts). */
export const printNoncePattern = /^[0-9a-f]{32}$/;

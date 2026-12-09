import { timingSafeEqual } from "node:crypto";

/**
 * Whether a request comes from Vercel Cron: it sends `Authorization: Bearer
 * <CRON_SECRET>`. Without a configured secret nothing is allowed.
 */
export function isCronAuthorized(authorization: string | null, secret: string | undefined) {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(authorization);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

import { expect, test } from "bun:test";

import { isCronAuthorized } from "./cron";

const secret = "a-cron-secret-of-some-length";

test("accepts only the exact bearer token", () => {
  expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  expect(isCronAuthorized(secret, secret)).toBe(false);
  expect(isCronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
  expect(isCronAuthorized("Bearer ", secret)).toBe(false);
  expect(isCronAuthorized(null, secret)).toBe(false);
});

test("refuses everything when no secret is configured", () => {
  expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
  expect(isCronAuthorized("Bearer undefined", undefined)).toBe(false);
});

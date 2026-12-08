import { describe, expect, test } from "bun:test";

import { isAllowedAdminEmail } from "./allowlist";

describe("isAllowedAdminEmail", () => {
  const allowlist = ["admin@example.com"];

  test("matches regardless of case and surrounding spaces", () => {
    expect(isAllowedAdminEmail("Admin@Example.com ", allowlist)).toBe(true);
  });

  test("rejects other, empty and look-alike emails", () => {
    expect(isAllowedAdminEmail("other@example.com", allowlist)).toBe(false);
    expect(isAllowedAdminEmail("admin@example.com.evil.io", allowlist)).toBe(false);
    expect(isAllowedAdminEmail("", allowlist)).toBe(false);
    expect(isAllowedAdminEmail(null, allowlist)).toBe(false);
  });
});

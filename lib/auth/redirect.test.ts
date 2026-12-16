import { describe, expect, test } from "bun:test";

import { safeAdminPath } from "./redirect";

describe("safeAdminPath", () => {
  test("keeps admin paths and their query", () => {
    expect(safeAdminPath("/admin/universities?page=2")).toBe("/admin/universities?page=2");
  });

  test("falls back for anything else", () => {
    for (const value of [
      null,
      "",
      "/",
      "https://evil.io/admin",
      "//evil.io/admin",
      "/admin\\@evil.io",
      "/administrator-but-not/x/../../evil",
      "/admin/../evil",
      "/administrators",
    ]) {
      const result = safeAdminPath(value);
      expect(result.startsWith("/admin")).toBe(true);
      expect(result.includes("evil")).toBe(false);
      expect(result).toBe("/admin");
    }
  });
});

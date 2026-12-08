import { describe, expect, test } from "bun:test";

import { activeHref } from "./nav";

describe("activeHref", () => {
  test("overview only marks itself", () => {
    expect(activeHref("/admin")).toBe("/admin");
    expect(activeHref("/admin/unknown")).toBeNull();
  });

  test("the longest matching link wins", () => {
    expect(activeHref("/admin/resources")).toBe("/admin/resources");
    expect(activeHref("/admin/resources/new")).toBe("/admin/resources/new");
    expect(activeHref("/admin/resources/0b6f4a52-7c1e-4d0e-9a51-2f3b9c8d1e00")).toBe("/admin/resources");
  });

  test("nested pages mark their section but look-alike prefixes do not", () => {
    expect(activeHref("/admin/programs/x/subjects/new")).toBe("/admin/programs");
    expect(activeHref("/admin/accounts")).toBeNull();
  });
});

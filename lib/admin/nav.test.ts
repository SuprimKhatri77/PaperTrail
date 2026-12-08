import { describe, expect, test } from "bun:test";
import { SquaresFour } from "@phosphor-icons/react/ssr";

import { isActive } from "./nav";

describe("isActive", () => {
  const overview = { href: "/admin", label: "Overview", icon: SquaresFour, exact: true };
  const account = { href: "/admin/account", label: "Account", icon: SquaresFour };

  test("exact items match only their own path", () => {
    expect(isActive("/admin", overview)).toBe(true);
    expect(isActive("/admin/account", overview)).toBe(false);
  });

  test("other items match nested paths but not look-alike prefixes", () => {
    expect(isActive("/admin/account/sessions", account)).toBe(true);
    expect(isActive("/admin/accounts", account)).toBe(false);
  });
});

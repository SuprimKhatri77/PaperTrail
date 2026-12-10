import { expect, test } from "bun:test";

import { cn } from "./utils";

test("joins classes and skips falsy values", () => {
  expect(cn("a", false, null, undefined, "b")).toBe("a b");
});

test("a later class wins over one setting the same property", () => {
  expect(cn("h-8 px-3", "h-7 px-2")).toBe("h-7 px-2");
  expect(cn("inline-flex", "hidden sm:inline-flex")).toBe("hidden sm:inline-flex");
  expect(cn("text-sm", "text-xs")).toBe("text-xs");
});

test("theme colours, sizes and custom names don't clash with each other", () => {
  // Colour and size both use text-*: both stay.
  expect(cn("text-ink-muted", "text-[13px]")).toBe("text-ink-muted text-[13px]");
  expect(cn("bg-surface", "border-line", "text-ink")).toBe("bg-surface border-line text-ink");
  // The theme's own shadow, easing and animation names merge like Tailwind's.
  expect(cn("shadow-sm", "shadow-float")).toBe("shadow-float");
  expect(cn("ease-out", "ease-drawer")).toBe("ease-drawer");
  expect(cn("animate-fade", "animate-shimmer")).toBe("animate-shimmer");
  // Different variants never clash.
  expect(cn("data-[state=open]:animate-drawer-in-left", "data-[state=closed]:animate-drawer-out-left")).toBe(
    "data-[state=open]:animate-drawer-in-left data-[state=closed]:animate-drawer-out-left",
  );
});

import { describe, expect, test } from "bun:test";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";

import { actionCallFailed, staleDeployMessage } from "./action-errors";

describe("actionCallFailed", () => {
  test("asks for a reload when the action is from an older deploy", () => {
    expect(actionCallFailed(new UnrecognizedActionError("Server Action unavailable"), "Could not save.")).toBe(
      staleDeployMessage,
    );
  });

  test("keeps the fallback for network and server errors", () => {
    expect(actionCallFailed(new TypeError("Failed to fetch"), "Could not save.")).toBe("Could not save.");
    expect(actionCallFailed(undefined, "Could not save.")).toBe("Could not save.");
  });
});

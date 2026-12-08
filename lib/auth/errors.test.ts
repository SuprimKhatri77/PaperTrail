import { describe, expect, test } from "bun:test";

import { authErrorMessage } from "./errors";

describe("authErrorMessage", () => {
  test("rate limits win over any code", () => {
    expect(authErrorMessage({ status: 429, code: "INVALID_EMAIL_OR_PASSWORD" })).toMatch(/Too many attempts/);
  });

  test("maps known codes and falls back to the server message", () => {
    expect(authErrorMessage({ code: "EMAIL_NOT_VERIFIED", status: 403 })).toMatch(/Confirm your email/);
    expect(authErrorMessage({ status: 403, message: "This email cannot create an admin account." })).toBe(
      "This email cannot create an admin account.",
    );
    expect(authErrorMessage(null)).toBe("Something went wrong. Try again.");
  });
});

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

  test("two-step sign-in codes say what to do next", () => {
    expect(authErrorMessage({ code: "INVALID_CODE", status: 401 })).toMatch(/isn't right/);
    expect(authErrorMessage({ code: "OTP_HAS_EXPIRED", status: 400 })).toMatch(/Send a new one/);
    expect(authErrorMessage({ code: "INVALID_TWO_FACTOR_COOKIE", status: 401 })).toMatch(/password again/);
  });
});

import { describe, expect, test } from "bun:test";

import { emailList, parseServerEnv } from "./env-schema";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5433/db",
  UPSTASH_REDIS_REST_URL: "http://localhost:8079",
  UPSTASH_REDIS_REST_TOKEN: "token",
  BETTER_AUTH_SECRET: "x".repeat(32),
  ADMIN_EMAILS: "admin@example.com",
};

describe("parseServerEnv", () => {
  test("accepts a complete environment and fills defaults", () => {
    const env = parseServerEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.SMTP_URL).toBe("smtp://localhost:1026");
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  test("names every missing or invalid variable", () => {
    expect(() =>
      parseServerEnv({ ...valid, DATABASE_URL: "not a url", BETTER_AUTH_SECRET: "short" }),
    ).toThrow(/DATABASE_URL[\s\S]*BETTER_AUTH_SECRET/);
  });
});

describe("emailList", () => {
  test("splits on commas and whitespace and lowercases", () => {
    expect(emailList.parse(" A@Example.com, b@example.com\nc@example.com ")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });

  test("rejects an empty list or an invalid email", () => {
    expect(emailList.safeParse(" , ").success).toBe(false);
    expect(emailList.safeParse("admin@example.com, nope").success).toBe(false);
  });
});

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
    expect(env.EMAIL_PROVIDER).toBe("smtp");
    expect(env.SMTP_HOST).toBe("localhost");
    expect(env.SMTP_PORT).toBe(1026);
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  test("SMTP: the port comes from a string; user and password go together", () => {
    expect(parseServerEnv({ ...valid, SMTP_HOST: "mail.test", SMTP_PORT: "465" }).SMTP_PORT).toBe(465);
    expect(() => parseServerEnv({ ...valid, SMTP_USER: "someone" })).toThrow(/SMTP_PASSWORD/);
  });

  test("Turnstile's site key and secret go together", () => {
    expect(() => parseServerEnv({ ...valid, TURNSTILE_SITE_KEY: "0x4site" })).toThrow(/TURNSTILE_SECRET_KEY/);
    expect(() => parseServerEnv({ ...valid, TURNSTILE_SECRET_KEY: "0x4secret" })).toThrow(/TURNSTILE_SECRET_KEY/);
    expect(
      parseServerEnv({ ...valid, TURNSTILE_SITE_KEY: "0x4site", TURNSTILE_SECRET_KEY: "0x4secret" }).TURNSTILE_SITE_KEY,
    ).toBe("0x4site");
  });

  test("Resend needs its key", () => {
    expect(() => parseServerEnv({ ...valid, EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(parseServerEnv({ ...valid, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_x" }).EMAIL_PROVIDER).toBe(
      "resend",
    );
    expect(() => parseServerEnv({ ...valid, EMAIL_PROVIDER: "sendgrid" })).toThrow(/EMAIL_PROVIDER/);
  });

  test("names every missing or invalid variable", () => {
    expect(() => parseServerEnv({ ...valid, DATABASE_URL: "not a url", BETTER_AUTH_SECRET: "short" })).toThrow(
      /DATABASE_URL[\s\S]*BETTER_AUTH_SECRET/,
    );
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

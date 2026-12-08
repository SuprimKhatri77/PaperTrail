import { describe, expect, test } from "bun:test";

import { parseServerEnv } from "./env-schema";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5433/db",
  UPSTASH_REDIS_REST_URL: "http://localhost:8079",
  UPSTASH_REDIS_REST_TOKEN: "token",
};

describe("parseServerEnv", () => {
  test("accepts a complete environment and defaults NODE_ENV", () => {
    const env = parseServerEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.DATABASE_URL).toBe(valid.DATABASE_URL);
  });

  test("names every missing or invalid variable", () => {
    expect(() =>
      parseServerEnv({ ...valid, DATABASE_URL: "not a url", UPSTASH_REDIS_REST_TOKEN: "" }),
    ).toThrow(/DATABASE_URL[\s\S]*UPSTASH_REDIS_REST_TOKEN/);
  });
});

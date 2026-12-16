import { describe, expect, test } from "bun:test";

import { describeDbError } from "./db-errors";

describe("describeDbError", () => {
  test("maps a unique violation wrapped by Drizzle to the slug field", () => {
    const wrapped = { query: "insert", cause: { code: "23505", constraint_name: "universities_slug_unique" } };
    expect(describeDbError(wrapped)).toEqual({
      field: "slug",
      error: "Another university already uses this URL name.",
    });
  });

  test("explains restricted deletes", () => {
    const error = { code: "23503", constraint_name: "programs_university_id_universities_id_fk" };
    expect(describeDbError(error)?.error).toMatch(/programs first/);
  });

  test("returns null for errors that are not Postgres constraint errors", () => {
    expect(describeDbError(new Error("network down"))).toBeNull();
    expect(describeDbError({ code: "ECONNREFUSED" })).toBeNull();
  });
});

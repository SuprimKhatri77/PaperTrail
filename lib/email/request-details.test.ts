import { describe, expect, test } from "bun:test";

import { describePlace, describeRequest, describeUserAgent, describeWhen } from "./request-details";

describe("describeUserAgent", () => {
  test.each([
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Chrome on macOS",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Edge on Windows",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Safari on iOS",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Chrome on Android",
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Linux"],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0",
      "Opera on Windows",
    ],
  ])("%s", (userAgent, expected) => {
    expect(describeUserAgent(userAgent)).toBe(expected);
  });

  test("unknown or missing", () => {
    expect(describeUserAgent("curl/8.7.1")).toBeNull();
    expect(describeUserAgent(null)).toBeNull();
    expect(describeUserAgent("")).toBeNull();
  });
});

describe("describePlace", () => {
  test("city and country from Vercel's headers", () => {
    const headers = new Headers({ "x-vercel-ip-city": "Kathmandu", "x-vercel-ip-country": "NP" });
    expect(describePlace(headers)).toBe("Kathmandu, Nepal");
  });

  test("decodes the city", () => {
    const headers = new Headers({ "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country": "BR" });
    expect(describePlace(headers)).toBe("São Paulo, Brazil");
  });

  test("country only, nothing, or a malformed value", () => {
    expect(describePlace(new Headers({ "x-vercel-ip-country": "IN" }))).toBe("India");
    expect(describePlace(new Headers())).toBeNull();
    expect(describePlace(new Headers({ "x-vercel-ip-city": "%E0%A4%A", "x-vercel-ip-country": "nope" }))).toBe(
      "%E0%A4%A",
    );
  });
});

describe("describeWhen", () => {
  test("Nepal time, UTC+5:45", () => {
    expect(describeWhen(new Date("2026-12-09T04:57:00Z"))).toBe("9 December 2026, 10:42 (Nepal time)");
  });
});

test("describeRequest without headers", () => {
  const details = describeRequest(undefined, new Date("2026-01-01T00:00:00Z"));
  expect(details).toEqual({ when: "1 January 2026, 05:45 (Nepal time)", device: null, place: null });
});

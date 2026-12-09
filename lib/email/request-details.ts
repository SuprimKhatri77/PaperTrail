/**
 * Where and when an emailed request came from, in words: shown in security
 * emails so a reset you did not ask for stands out. Built from the request
 * headers only: the browser from User-Agent, the place from Vercel's geo
 * headers (absent locally). No IP address is shown.
 */
export type RequestDetails = {
  /** "9 December 2026, 10:42 (Nepal time)" */
  when: string;
  /** "Chrome on macOS", or null when the browser is not recognised. */
  device: string | null;
  /** "Kathmandu, Nepal", or null off Vercel. */
  place: string | null;
};

const whenFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function describeWhen(date: Date) {
  // en-GB puts " at " between date and time; a comma reads better in a list.
  return `${whenFormat.format(date).replace(" at ", ", ")} (Nepal time)`;
}

// Order matters: Edge and Opera also say "Chrome", and Chrome also says "Safari".
const browsers: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Version\/[\d.]+.*Safari\//, "Safari"],
];
const systems: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"],
];

export function describeUserAgent(userAgent: string | null | undefined) {
  if (!userAgent) return null;
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = systems.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? null;
}

const regions = new Intl.DisplayNames(["en"], { type: "region" });

export function describePlace(headers: Headers) {
  const city = decodeHeader(headers.get("x-vercel-ip-city"));
  const code = headers.get("x-vercel-ip-country");
  let country: string | null = null;
  if (code && /^[A-Z]{2}$/.test(code)) {
    try {
      country = regions.of(code) ?? code;
    } catch {
      country = code;
    }
  }
  return [city, country].filter(Boolean).join(", ") || null;
}

function decodeHeader(value: string | null) {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function describeRequest(headers: Headers | null | undefined, now = new Date()): RequestDetails {
  return {
    when: describeWhen(now),
    device: describeUserAgent(headers?.get("user-agent")),
    place: headers ? describePlace(headers) : null,
  };
}

/** Public site settings, safe to import from client components. */
export const site = {
  name: "Hernehoraa",
  description:
    "Past-year question papers and notes for university and school students, organised by course, semester and subject.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3010",
  /** For privacy questions and takedown requests (forwarded by Cloudflare Email Routing). */
  email: "hello@hernehoraa.com",
} as const;

export function absoluteUrl(path = "/") {
  return new URL(path, site.url).toString();
}

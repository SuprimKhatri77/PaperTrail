/** Public site settings, safe to import from client components. */
export const site = {
  name: "PaperTrail",
  description:
    "Past-year question papers and notes for university and school students, organised by course, semester and subject.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3010",
} as const;

export function absoluteUrl(path = "/") {
  return new URL(path, site.url).toString();
}

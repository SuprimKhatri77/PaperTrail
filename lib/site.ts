/** Public site settings, safe to import from client components. */
export const site = {
  name: "Hernehoraa",
  description:
    "Past-year question papers and notes for university and school students, organised by course, semester and subject.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3010",
  /** For privacy questions and takedown requests (forwarded by Cloudflare Email Routing). */
  email: "hello@hernehoraa.com",
} as const;

/** The one address search engines may index. Staging, previews and local runs are kept out of search. */
export const productionHost = "www.hernehoraa.com";

/** Whether `url` (the site's own address by default) is the live site. */
export function isProductionSite(url: string = site.url) {
  return new URL(url).hostname === productionHost;
}

export function absoluteUrl(path = "/") {
  return new URL(path, site.url).toString();
}

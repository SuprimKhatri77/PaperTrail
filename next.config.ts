import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

import { printPassKeys } from "./lib/print-pass/keys";
import { isProductionSite } from "./lib/site";

// A deploy without the secret would build in no key, and every paid print would be refused after its download was
// counted: stop the build instead.
if (process.env.VERCEL && !process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET must be set at build time: the print pass's public key comes from it");
}

const nextConfig: NextConfig = {
  env: {
    // The print pass's public key (lib/print-pass), from the server's own secret: built into the browser's code, so a
    // pasted script can't swap it. Empty without the secret (clean prints are then refused).
    NEXT_PUBLIC_PRINT_PASS_KEY: process.env.BETTER_AUTH_SECRET
      ? printPassKeys(process.env.BETTER_AUTH_SECRET).publicKey
      : "",
    // Which Vercel deployment this is (production, preview), for Sentry in the browser (lib/sentry-options); empty
    // off Vercel, which keeps Sentry off there.
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? "",
  },
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  cacheComponents: true,
  // 'use cache: remote' entries live in Redis (Upstash in production).
  cacheHandlers: {
    remote: require.resolve("./cache-handlers/redis.mjs"),
  },
  cacheLife: {
    // Public catalog: every admin write clears it at once via updateTag. The
    // hourly refresh is the safety net for changes made outside the admin
    // (SQL in the database console) or a clear that didn't reach Redis.
    // Expire matches the handler's 30-day Redis TTL cap. No stampede guard is
    // needed here: Next runs one fill per key per instance and the other
    // requests wait for it, and the hourly refresh happens in the background.
    catalog: {
      stale: 5 * 60,
      revalidate: 60 * 60,
      expire: 30 * 24 * 60 * 60,
    },
    // Explorer searches: the catalog's freshness, but each typed query is its
    // own Redis entry, so unpopular ones drop out after a day.
    search: {
      stale: 5 * 60,
      revalidate: 60 * 60,
      expire: 24 * 60 * 60,
    },
  },
  // Crawlers that get each page's metadata before its HTML streams, so a missing
  // paper or subject (notFound() in generateMetadata) answers 404 and a moved
  // paper's old address a real 308, not a 200 with a client-side fallback.
  // Next's own list (next/dist/shared/lib/router/utils/html-bots.js, copied
  // here as Next 16.5 has it) leaves out Googlebot because it runs JavaScript,
  // so Search Console reported these pages as soft 404s; it is added back.
  // AI search crawlers (OpenAI, Anthropic, Perplexity, Common Crawl, Amazon, Meta) are added too: many don't run
  // JavaScript, and should get the same complete page, with its metadata in <head> and real status codes.
  htmlLimitedBots:
    /Googlebot|[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|CCBot|Amazonbot|meta-externalagent/i,
  partialPrefetching: true,
  poweredByHeader: false,
  // The service worker (public/sw.js): always fetched fresh, so a fix reaches
  // phones on their next visit, and limited to this site plus the storage host
  // it saves papers from.
  // The Overview page, later My semester, is gone (25 Dec): old links and bookmarks land on the home page.
  async redirects() {
    return [
      { source: "/overview", destination: "/", permanent: true },
      { source: "/my-semester", destination: "/", permanent: true },
    ];
  },
  async headers() {
    return [
      // No other site may frame these pages (an admin clicking through a hidden frame); the site's own PDF frames are
      // same-origin, so 'self' stays allowed. A full CSP waits on nonces for the inline theme scripts.
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Staging, previews and local builds: every response says noindex, so a leaked staging link stays out of search.
      ...(isProductionSite()
        ? []
        : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self'; connect-src 'self' https://*.hernehoraa.com https://*.ufs.sh",
          },
        ],
      },
    ];
  },
  typedRoutes: true,
  turbopack: {
    // pagedjs's package entry is its raw source, whose es5-ext dependency
    // breaks once bundled ("contains.call is not a function"); its prebuilt
    // ES module is self-contained. Only the browser loads it (the project
    // docs preview), so only that condition is mapped.
    resolveAlias: {
      pagedjs: { browser: "./node_modules/pagedjs/dist/paged.esm.js" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Source maps upload only when SENTRY_AUTH_TOKEN is set, so builds without it
// (local, CI) skip the upload and still pass.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
});

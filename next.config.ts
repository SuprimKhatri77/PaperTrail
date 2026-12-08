import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  cacheComponents: true,
  // 'use cache: remote' entries live in Redis (Upstash in production).
  cacheHandlers: {
    remote: require.resolve("./cache-handlers/redis.mjs"),
  },
  cacheLife: {
    // Public catalog: refreshed on every admin write via updateTag, so it can
    // live long. Expire matches the handler's 30-day Redis TTL cap.
    catalog: {
      stale: 5 * 60,
      revalidate: 24 * 60 * 60,
      expire: 30 * 24 * 60 * 60,
    },
  },
  partialPrefetching: true,
  poweredByHeader: false,
  typedRoutes: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

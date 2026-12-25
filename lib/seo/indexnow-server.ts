import "server-only";

import { after } from "next/server";

import { env } from "@/lib/env";
import { isProductionSite } from "@/lib/site";
import { querySitemapEntries } from "@/lib/catalog/queries";
import { redis, redisKey } from "@/lib/redis";
import { reportError } from "@/lib/report-error";
import { notifyIndexNow, type SnapshotStore } from "./indexnow";
import { buildSitemap } from "./sitemap-urls";

/** The URLs last sent to IndexNow, as a hash of URL -> lastModified. */
const snapshotKey = () => redisKey("indexnow:urls");

const store: SnapshotStore = {
  async read() {
    return (await redis.hgetall<Record<string, string>>(snapshotKey())) ?? {};
  },
  async write({ set, remove }) {
    if (Object.keys(set).length > 0) await redis.hset(snapshotKey(), set);
    if (remove.length > 0) await redis.hdel(snapshotKey(), ...remove);
  },
};

export function indexNowEnabled() {
  // Both: a staging deployment can be a Vercel "production" of its own project, at another address.
  return env.VERCEL_ENV === "production" && isProductionSite(env.SITE_URL);
}

export async function runIndexNow() {
  if (!indexNowEnabled()) return { skipped: true as const };
  return notifyIndexNow({
    sitemap: async () => buildSitemap(await querySitemapEntries()),
    store,
    siteUrl: env.SITE_URL,
  });
}

/** Runs after the response, so an admin save never waits on, or fails because of, IndexNow. */
export function scheduleIndexNow() {
  if (!indexNowEnabled()) return;
  after(async () => {
    try {
      await runIndexNow();
    } catch (error) {
      console.error("[indexnow]", error);
      reportError(error);
    }
  });
}

import "server-only";

import { revalidateTag } from "next/cache";

import { CATALOG_TAG } from "@/lib/catalog/cache";
import { scheduleIndexNow } from "@/lib/seo/indexnow-server";

/**
 * After an agent edit to the live catalog: the public pages show it on their
 * next request, and in production IndexNow hears about the changed pages, as
 * after an admin edit (lib/admin/action.ts). `revalidateTag` with expire 0,
 * not `updateTag`: this runs in a route handler, not a server action.
 */
export function catalogChanged() {
  revalidateTag(CATALOG_TAG, { expire: 0 });
  scheduleIndexNow();
}

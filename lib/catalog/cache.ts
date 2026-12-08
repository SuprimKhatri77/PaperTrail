/**
 * Every public catalog read is tagged with this. Admin writes call
 * updateTag(CATALOG_TAG): writes are rare, and counts on parent pages
 * change with almost any edit, so one tag keeps invalidation correct.
 */
export const CATALOG_TAG = "catalog";

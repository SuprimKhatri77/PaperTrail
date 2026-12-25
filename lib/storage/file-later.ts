import "server-only";

import { revalidateTag } from "next/cache";
import { after } from "next/server";

import { CATALOG_TAG } from "@/lib/catalog/cache";
import { storageReady } from "./r2";
import { fileResource } from "./filing";

/**
 * Files a just-saved resource's uploads under readable names once the
 * response has gone (lib/storage/filing.ts), then lets cached pages pick up
 * the new links. Until then the upload's own key keeps working.
 */
export function fileLater(resourceId: string) {
  if (!storageReady()) return;
  after(() =>
    fileResource(resourceId, {
      onChanged: () => revalidateTag(CATALOG_TAG, { expire: 0 }),
    }),
  );
}

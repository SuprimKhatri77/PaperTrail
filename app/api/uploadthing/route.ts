import { createRouteHandler } from "uploadthing/next";

import { fileRouter } from "@/lib/storage/file-router";

export const { GET, POST } = createRouteHandler({ router: fileRouter });

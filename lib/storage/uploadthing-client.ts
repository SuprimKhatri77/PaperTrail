import { generateReactHelpers } from "@uploadthing/react";

import type { AppFileRouter } from "./file-router";

export const { useUploadThing, uploadFiles } = generateReactHelpers<AppFileRouter>();

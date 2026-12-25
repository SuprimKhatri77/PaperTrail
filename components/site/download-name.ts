import { fileNameSlug } from "@/lib/catalog/slug";

/** "microprocessor-2024-fall-regular.pdf", keeping the stored file's extension. */
export function downloadName(subject: string, title: string, storedName: string) {
  const extension = /\.[a-z0-9]{2,5}$/i.exec(storedName)?.[0].toLowerCase() ?? "";
  return `${fileNameSlug(`${subject} ${title}`) || "download"}${extension}`;
}

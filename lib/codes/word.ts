import "server-only";

import { inflateRawSync } from "node:zlib";

import { Packer } from "docx";

import { buildDocument } from "@/lib/project-docs/docx";
import type { ImageType, ImageMap } from "@/lib/project-docs/images";
import type { ProjectDoc } from "@/lib/project-docs/model";
import { readZip } from "@/lib/project-docs/stored-zip";

/*
 * The Word file is built here, after the code is checked, so the formatting never ships in the page. The pictures
 * stay in the browser (a report's screenshots would pass Vercel's 4.5 MB request limit): the browser sends each one's
 * id, type and size, the file is built with a stand-in for each (a few marker bytes), and the reply says which entry
 * in the file holds which picture, for the browser to put the real bytes in (replaceZipEntries).
 */

export type ImageInfo = { id: string; type: ImageType; width: number; height: number };

const marker = "HHIMG:";

export async function buildWordFile(doc: ProjectDoc, infos: readonly ImageInfo[], stamp?: string) {
  const encoder = new TextEncoder();
  const images: ImageMap = new Map(
    infos.map((info) => [info.id, { ...info, data: encoder.encode(`${marker}${info.id}`) }]),
  );
  const file = new Uint8Array(await Packer.toBuffer(buildDocument(doc, images, { stamp })));

  const decoder = new TextDecoder();
  const media: Record<string, string> = {};
  for (const entry of readZip(file)) {
    if (!entry.name.startsWith("word/media/")) continue;
    const bytes = entry.method === 0 ? entry.data : new Uint8Array(inflateRawSync(entry.data));
    const text = decoder.decode(bytes.subarray(0, 512));
    if (text.startsWith(marker)) media[entry.name] = text.slice(marker.length);
  }
  return { file, media };
}

/**
 * Moves every paper's and note's files to R2 under readable names
 * (lib/storage/filing.ts): files still on UploadThing are copied over, and
 * R2 uploads not filed yet are moved to their catalog key. UploadThing's
 * copies are left alone; they go when UploadThing is switched off.
 *
 *   bun --preload ./tests/setup.ts --env-file=.env.local scripts/move-files-to-r2.ts          # dry run: prints the plan
 *   bun --preload ./tests/setup.ts --env-file=.env.local scripts/move-files-to-r2.ts --apply  # does it
 *
 * Options: --limit <n> resources, --out <file> for the old → new list (CSV),
 * --max-gb <n> (default 3): it refuses to start if the files add up to more.
 * It's safe to run again: filed files are skipped, and a file that fails
 * keeps its old link and is retried next time. Pages cached by the site pick
 * up the new links when their cache expires; the old ones work until then.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { type ResourceFile, resourceFiles, resources } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { type FilePlace, storedFileKey, storedFileName } from "@/lib/storage/file-key";
import { fileResource, placeOf } from "@/lib/storage/filing";
import { storageCapBytes, storedBytes } from "@/lib/storage/quota";
import { storageReady } from "@/lib/storage/r2";

const { values: options } = parseArgs({
  options: {
    apply: { type: "boolean", default: false },
    limit: { type: "string" },
    out: { type: "string" },
    "max-gb": { type: "string", default: "3" },
  },
});

/** Titles that say nothing about the paper: read the PDF and fix the title before filing it. */
const vagueTitle = /^(?:document|doc|scan|scanned|file|untitled|image|img|pdf|new|copy)\b|^[\d\s()_-]+$/i;

async function main() {
  const database = new URL(env.DATABASE_URL);
  console.log(`Database: ${database.host}${database.pathname}`);
  console.log(`Files: ${env.FILES_URL ?? "(FILES_URL not set)"} · bucket ${env.R2_BUCKET ?? "(not set)"}`);
  if (options.apply && !storageReady()) throw new Error("Set the R2_ variables and FILES_URL first.");

  const all = await db
    .select({ id: resources.id, title: resources.title })
    .from(resources)
    .orderBy(asc(resources.createdAt));
  const list = options.limit ? all.slice(0, Number(options.limit)) : all;

  // First the plan, so its size is known before anything is copied.
  const plan: { id: string; place: FilePlace; pending: ResourceFile[] }[] = [];
  const vague: string[] = [];
  for (const resource of list) {
    const place = await placeOf(resource.id);
    if (!place) continue;
    const files = await db.select().from(resourceFiles).where(eq(resourceFiles.resourceId, resource.id));
    const pending = files.filter((file) => file.storageKey !== storedFileKey(place, file));
    if (!pending.length) continue;
    plan.push({ id: resource.id, place, pending });
    if (vagueTitle.test(resource.title.trim())) vague.push(`${resource.id}  "${resource.title}"`);
  }
  const toMove = plan.reduce((sum, item) => sum + item.pending.length, 0);
  const bytes = plan.reduce((sum, item) => sum + item.pending.reduce((total, file) => total + file.sizeBytes, 0), 0);
  const maxBytes = Number(options["max-gb"]) * 1024 ** 3;
  console.log(`${toMove} files in ${plan.length} resources to move, ${(bytes / 1024 ** 2).toFixed(1)} MB in all.`);
  if (options.apply && !(bytes <= maxBytes)) {
    throw new Error(`That's over the ${options["max-gb"]} GB cap (--max-gb), so nothing was copied.`);
  }
  const stored = await storedBytes();
  console.log(`R2 holds ${(stored / 1024 ** 2).toFixed(1)} MB now; uploads stop at ${storageCapBytes / 1000 ** 3} GB.`);
  if (options.apply && stored + bytes > storageCapBytes) {
    throw new Error("With these files R2 would pass the storage cap, so nothing was copied.");
  }

  const rows: string[] = ["resource_id,old_key,new_key,old_name,new_name,result"];
  let filed = 0;
  let failed = 0;
  for (const [index, { id, place, pending }] of plan.entries()) {
    let outcome = new Map<string, string>();
    if (options.apply) {
      const result = await fileResource(id);
      filed += result.filed;
      failed += result.failed.length;
      outcome = new Map(result.failed.map((failure) => [failure.key, `failed: ${failure.error}`]));
    }
    for (const file of pending) {
      const target = storedFileKey(place, file);
      const result = options.apply ? (outcome.get(file.storageKey) ?? "moved") : "planned";
      rows.push(
        [id, file.storageKey, target, file.name, storedFileName(place, file), result]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(","),
      );
      if (!options.apply && rows.length <= 21) console.log(`  ${file.name}  →  ${target}`);
    }
    if (options.apply && (index + 1) % 25 === 0) {
      console.log(`  ${index + 1}/${plan.length} resources, ${filed} files moved, ${failed} failed`);
    }
  }

  if (options.out) writeFileSync(options.out, `${rows.join("\n")}\n`);
  console.log(
    options.apply
      ? `Moved ${filed} of ${toMove} files; ${failed} failed (run again to retry).`
      : `Dry run: nothing copied.${toMove > 20 ? " (first 20 shown)" : ""} Add --apply to do it.`,
  );
  if (vague.length) {
    console.log(`\n${vague.length} resources have a vague title; read their PDF and fix the title first:`);
    for (const line of vague) console.log(`  ${line}`);
  }
}

await main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());

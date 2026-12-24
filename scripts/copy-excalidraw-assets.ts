/**
 * Copies Excalidraw's fonts from node_modules into public/excalidraw/fonts, so
 * the diagram canvas serves them from this site instead of esm.sh (about 280
 * files, ~13 MB: too big to commit). Runs before `dev` and `build`; skipped
 * when the copy already matches the installed version.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const packageDir = join(root, "node_modules/@excalidraw/excalidraw");
const source = join(packageDir, "dist/prod/fonts");
const target = join(root, "public/excalidraw");
const marker = join(target, ".version");

const version = (JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8")) as { version: string }).version;

if (!existsSync(source)) {
  console.error(`[excalidraw-assets] ${source} not found: run bun install first`);
  process.exit(1);
}

if (existsSync(marker) && readFileSync(marker, "utf8").trim() === version && existsSync(join(target, "fonts"))) {
  console.log(`[excalidraw-assets] fonts for ${version} already in public/excalidraw`);
} else {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(source, join(target, "fonts"), { recursive: true });
  writeFileSync(marker, `${version}\n`);
  console.log(`[excalidraw-assets] copied fonts for ${version} to public/excalidraw`);
}

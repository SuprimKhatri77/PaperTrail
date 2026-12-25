import { slugify } from "@/lib/catalog/slug";

/**
 * Where a paper's or note's file is stored in R2, built from the catalog so
 * the bucket reads like the site:
 *
 *   pu/bca/numerical-method/papers/2023-fall-to-2026-spring-da1e32.pdf
 *   neb/class-10/science/notes/unit-3-light-4b2a9c/page-01.jpg
 *
 * The end of the resource's id keeps two resources with the same slug apart
 * (a slug can be reused after its resource is deleted). Keys are fixed once
 * written: renaming a resource later doesn't move its files.
 */

export type FilePlace = {
  /** Its short name ("PU") when it has one, else its slug. */
  university: { slug: string; shortName: string | null } | null;
  program: { slug: string; shortName: string | null } | null;
  schoolClass: { slug: string } | null;
  subject: { slug: string; name: string };
  resource: { id: string; slug: string; title: string; kind: "question_paper" | "note" | "syllabus" };
};

const folders = { question_paper: "papers", note: "notes", syllabus: "syllabus" } as const;

const extensions: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** The file extension for an allowed type, or null for any other. */
export function extensionFor(mimeType: string): string | null {
  return extensions[mimeType] ?? null;
}

function segment(value: string, fallback: string) {
  return slugify(value) || fallback;
}

/** The R2 key for one of a resource's files. `position` is its page order (0 for a single PDF). */
export function storedFileKey(
  place: FilePlace,
  file: { mimeType: string; kind: "pdf" | "image"; position: number },
): string {
  const extension = extensionFor(file.mimeType);
  if (!extension) throw new Error(`No key for a file of type ${file.mimeType}`);
  const where = place.schoolClass
    ? ["neb", segment(place.schoolClass.slug, "class")]
    : [place.university, place.program].map((part, at) =>
        segment(part?.shortName || part?.slug || "", at === 0 ? "university" : "program"),
      );
  const name = `${segment(place.resource.slug, "file")}-${place.resource.id.replace(/-/g, "").slice(0, 6)}`;
  const base = [...where, segment(place.subject.slug, "subject"), folders[place.resource.kind]];
  return file.kind === "image"
    ? [...base, name, `page-${String(file.position + 1).padStart(2, "0")}.${extension}`].join("/")
    : [...base, `${name}.${extension}`].join("/");
}

/**
 * The name a browser saves the file as (sent as its Content-Disposition), the
 * same as the site's download button gives: "numerical-method-2024-fall.pdf".
 */
export function storedFileName(place: FilePlace, file: { mimeType: string; kind: "pdf" | "image"; position: number }) {
  const extension = extensionFor(file.mimeType) ?? "bin";
  const page = file.kind === "image" ? ` page ${file.position + 1}` : "";
  return `${slugify(`${place.subject.name} ${place.resource.title}${page}`) || "download"}.${extension}`;
}

/** Keys that are still where an upload left them, not yet filed under a readable name. */
export const unfiledPrefixes = ["incoming/", "submissions/"] as const;

export function isUnfiledKey(key: string) {
  return unfiledPrefixes.some((prefix) => key.startsWith(prefix));
}

/** R2 keys are paths; UploadThing keys are a single opaque token. */
export function isR2Key(key: string) {
  return key.includes("/");
}

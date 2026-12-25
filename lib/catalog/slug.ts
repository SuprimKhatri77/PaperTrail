/**
 * URL slug from free text: lowercase ASCII words joined by hyphens.
 * Returns "" when nothing usable is left (e.g. Devanagari-only names);
 * callers then ask for a slug explicitly.
 */
export function slugify(input: string, maxLength = 80): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > maxLength / 2 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/, "");
}

/**
 * A download's file name from a subject and title, as a slug. Spells out the
 * programming names a slug would lose: ".NET" is "dotnet" (not "net"), "C#"
 * is "csharp" and "C++" is "cpp" (not "c").
 */
export function fileNameSlug(input: string) {
  return slugify(
    input
      .replace(/\.net\b/gi, " dotnet")
      .replace(/\bc#/gi, "csharp")
      .replace(/\bc\+\+/gi, "cpp"),
  );
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(value: string) {
  return value.length > 0 && value.length <= 80 && SLUG_PATTERN.test(value);
}

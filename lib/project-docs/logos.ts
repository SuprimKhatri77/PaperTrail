import type { Details } from "./model";

/*
 * The cover logo. A report's cover carries the university's emblem, which
 * never changes, so the writer ships Pokhara, Tribhuvan and Kathmandu
 * University's (public/project-docs/logos, 1200 px PNGs drawn from the
 * universities' own vector logos) and starts reports on the emblem of the
 * university whose format they follow (universities.ts). A student can pick
 * that emblem, their college's own image, or none; Tribhuvan's and
 * Kathmandu's are offered only to drafts that picked them before the writer
 * had formats, until those formats exist.
 */

export const universityLogos = {
  pu: { name: "Pokhara University", url: "/project-docs/logos/pu.png", width: 1034, height: 1200 },
  tu: { name: "Tribhuvan University", url: "/project-docs/logos/tu.png", width: 1016, height: 1200 },
  ku: { name: "Kathmandu University", url: "/project-docs/logos/ku.png", width: 1200, height: 1200 },
} as const;

export type UniversityLogo = keyof typeof universityLogos;

export const logoSources = ["pu", "tu", "ku", "own", "none"] as const;
export type LogoSource = (typeof logoSources)[number];

export function isUniversityLogo(source: string | undefined): source is UniversityLogo {
  return source !== undefined && source in universityLogos;
}

/** The id a built-in logo goes by among the document's images (never stored, never in a draft file). */
export function universityLogoId(logo: UniversityLogo) {
  return `university-${logo}`;
}

/** Where the cover logo comes from; drafts from before the choice use their own image if they have one. */
export function logoSourceOf(details: Pick<Details, "logoSource" | "logoId">): LogoSource {
  return details.logoSource ?? (details.logoId ? "own" : "none");
}

/** The image id the cover prints, or null for none. */
export function coverLogoId(details: Pick<Details, "logoSource" | "logoId">): string | null {
  const source = logoSourceOf(details);
  if (isUniversityLogo(source)) return universityLogoId(source);
  return source === "own" ? details.logoId : null;
}

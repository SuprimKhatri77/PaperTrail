/*
 * Guesses a paper's or note's details from its file name, for bulk upload:
 * "BIT 2023 Fall regular.pdf" → 2023, "Fall regular"; "unit-3_notes.pdf" →
 * unit 3. Only a starting point: every guess is shown and can be edited.
 */

import { parseYears } from "./years";

export type FilenameGuess = {
  year: number | null;
  /** The oldest year, when the name gives a range ("2022-2024"): one PDF with several years' papers. */
  yearFrom: number | null;
  examLabel: string | null;
  unitNumber: number | null;
};

const seasons = ["Fall", "Spring", "Summer", "Winter"];
const sittings: [RegExp, string][] = [
  [/\bregular\b/, "regular"],
  [/\bback\b/, "back"],
  [/\bmake ?up\b/, "makeup"],
  [/\bmodel(?: ?(?:question|qn|q))?\b/, "model question"],
  [/\bpre ?board\b/, "pre-board"],
];

export function guessFromFilename(fileName: string, currentYear = new Date().getFullYear()): FilenameGuess {
  // "BIT_2023-Fall.regular.pdf" → "bit 2023 fall regular"; "Fall2020" → "fall 2020"
  const words = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_\-.+()[\]]+/g, " ")
    .replace(/([a-z])(\d)|(\d)([a-z])/gi, "$1$3 $2$4")
    .toLowerCase();

  // A four-digit year the form accepts (exam years are AD, up to next year).
  const valid = (value: number) => value >= 1950 && value <= currentYear + 1;
  const single = [...words.matchAll(/(?<!\d)(\d{4})(?!\d)/g)].map((match) => Number(match[1])).find(valid) ?? null;
  // Or a range of them: "2022-2024", "2022_2024", "2022 to 2024", or "2022-24"
  // (two digits only right after a dash, so "2023-12-05" stays 2023).
  const range = [
    ...words.matchAll(/(?<!\d)(\d{4})\s+(?:to\s+)?(\d{4})(?!\d)/g),
    ...fileName.matchAll(/(?<!\d)(\d{4})\s*[-–]\s*(\d{2})(?!\d)/g),
  ]
    .map((match) => parseYears(`${match[1]}-${match[2]}`))
    .find((years) => years?.yearFrom && valid(years.yearFrom) && valid(years.year));
  const year = range?.year ?? single;
  const yearFrom = range?.yearFrom ?? null;

  const season = seasons.find((name) => new RegExp(`\\b${name.toLowerCase()}\\b`).test(words));
  const sitting = sittings.find(([pattern]) => pattern.test(words))?.[1];
  const examLabel = season ? [season, sitting].filter(Boolean).join(" ") : sitting ? capitalize(sitting) : null;

  const unit = words.match(/\b(?:unit|u|ch|chapter)\s?(\d{1,2})\b/);
  const unitNumber = unit && Number(unit[1]) >= 1 ? Number(unit[1]) : null;

  return { year, yearFrom, examLabel, unitNumber };
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

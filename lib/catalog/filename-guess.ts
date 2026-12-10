/*
 * Guesses a paper's or note's details from its file name, for bulk upload:
 * "BIT 2023 Fall regular.pdf" → 2023, "Fall regular"; "unit-3_notes.pdf" →
 * unit 3. Only a starting point: every guess is shown and can be edited.
 */

export type FilenameGuess = {
  year: number | null;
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
  const year =
    [...words.matchAll(/(?<!\d)(\d{4})(?!\d)/g)]
      .map((match) => Number(match[1]))
      .find((value) => value >= 1950 && value <= currentYear + 1) ?? null;

  const season = seasons.find((name) => new RegExp(`\\b${name.toLowerCase()}\\b`).test(words));
  const sitting = sittings.find(([pattern]) => pattern.test(words))?.[1];
  const examLabel = season ? [season, sitting].filter(Boolean).join(" ") : sitting ? capitalize(sitting) : null;

  const unit = words.match(/\b(?:unit|u|ch|chapter)\s?(\d{1,2})\b/);
  const unitNumber = unit && Number(unit[1]) >= 1 ? Number(unit[1]) : null;

  return { year, examLabel, unitNumber };
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

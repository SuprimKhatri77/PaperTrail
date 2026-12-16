/** Longest query we search for; extra words are ignored. */
const MAX_WORDS = 8;
const MAX_WORD_LENGTH = 40;

/**
 * Lowercased letters/digits words joined by single spaces, or "" when there
 * is nothing searchable. Punctuation splits words ("CMP-214" → "cmp 214").
 */
export function normalizeSearch(input: string) {
  const words =
    input
      .toLowerCase()
      .normalize("NFKC")
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words
    .slice(0, MAX_WORDS)
    .map((word) => word.slice(0, MAX_WORD_LENGTH))
    .join(" ");
}

/**
 * A to_tsquery string where every word must match as a prefix:
 * "bca sem 1" → "bca:* & sem:* & 1:*". Safe to pass as a parameter because
 * normalizeSearch leaves only letters and digits.
 */
export function toPrefixQuery(normalized: string) {
  return normalized
    .split(" ")
    .filter(Boolean)
    .map((word) => `${word}:*`)
    .join(" & ");
}

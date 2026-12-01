/**
 * Turns text into the words the lexical index compares.
 *
 * Deliberately simple: lowercase, drop accents, split on anything that is not a letter or
 * digit, remove common English "function words", and strip a plural "s". No stemmer, no
 * language model. Visitors' questions are short, and a plain rule is easy to explain and to test.
 */

/** Words that carry no meaning for finding a passage. Removing them stops "what is the" from matching everything. */
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for", "from", "how", "i", "if",
  "in", "is", "it", "me", "my", "of", "on", "or", "our", "so", "that", "the", "their", "there", "they",
  "this", "to", "was", "we", "what", "when", "where", "which", "who", "why", "will", "with", "you", "your",
]);

/** Splits `text` into index terms. Returns an empty array for text with no usable words. */
export function tokenize(text: string): string[] {
  const terms: string[] = [];
  const words = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  for (const word of words) {
    if (word.length === 0 || STOP_WORDS.has(word)) continue;
    // "refunds" and "refund" must match. Words ending in "ss" ("class") or short words are kept as they are.
    const term = word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
    terms.push(term);
  }
  return terms;
}

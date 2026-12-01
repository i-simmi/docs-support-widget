/**
 * URL-safe slugs for document ids and section anchors.
 *
 * Why: citation ids and link anchors must be predictable, so the same heading always
 * produces the same anchor, whatever accents, capitals or punctuation it contains.
 */

/**
 * Turns any heading or file name into a lowercase, ASCII, hyphen-separated slug.
 * Accents are removed first (`Café` -> `cafe`) so `é` does not turn into a hyphen.
 * Returns `fallback` when nothing usable is left (for example a heading that is only symbols).
 */
export function slugify(text: string, fallback = "section"): string {
  const slug = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : fallback;
}

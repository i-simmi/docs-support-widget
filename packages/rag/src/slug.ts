/** Lowercase ASCII slug. Accents are stripped first so `Café` gives `cafe`, not `caf-`. */
export function slugify(text: string, fallback = "section"): string {
  const slug = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : fallback;
}

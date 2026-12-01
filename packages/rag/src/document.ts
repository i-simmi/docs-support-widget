/**
 * Turns the raw text of one file into a SourceDocument.
 *
 * Kept free of file-system access so it can be unit tested with plain strings.
 * The loader (loader.ts) reads the files and calls this.
 */
import type { SourceDocument } from "./types.ts";
import { slugify } from "./slug.ts";

/**
 * Parses an optional YAML-style front matter block (`---` lines around `key: value` pairs).
 * Only flat `key: value` lines are supported on purpose: the owner's documents do not need
 * nested YAML, and a small parser is easier to audit than a dependency.
 */
function splitFrontMatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of (match[1] ?? "").split(/\r?\n/)) {
    const pair = /^([A-Za-z_]+):\s*(.*)$/.exec(line.trim());
    if (pair) meta[pair[1] ?? ""] = (pair[2] ?? "").replace(/^["']|["']$/g, "");
  }
  return { meta, body: raw.slice(match[0].length) };
}

/**
 * Builds a SourceDocument from a file name and its contents.
 *
 * The id comes from the file name so that a citation id stays the same when the text
 * is edited. The URL defaults to `/docs/<id>`; an owner can override it per file with
 * `url:` in the front matter, which is how real pages are linked.
 */
export function parseDocument(fileName: string, raw: string): SourceDocument {
  const { meta, body } = splitFrontMatter(raw);
  const stem = fileName.replace(/\.(md|markdown|txt)$/i, "");
  const id = slugify(stem, "document");
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  const title = meta["title"] ?? heading ?? stem.replace(/[-_]+/g, " ").trim();
  const url = meta["url"] ?? `/docs/${id}`;
  return { id, title, url, text: body.trim() };
}

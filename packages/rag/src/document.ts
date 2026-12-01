import type { SourceDocument } from "./types.ts";
import { slugify } from "./slug.ts";

// Flat `key: value` front matter only. Nested YAML is not needed here, and a dependency
// would be more to audit than the twelve lines below.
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

// The id comes from the file name, so a citation keeps its id when the text is edited.
export function parseDocument(fileName: string, raw: string): SourceDocument {
  const { meta, body } = splitFrontMatter(raw);
  const stem = fileName.replace(/\.(md|markdown|txt)$/i, "");
  const id = slugify(stem, "document");
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  const title = meta["title"] ?? heading ?? stem.replace(/[-_]+/g, " ").trim();
  return { id, title, url: meta["url"] ?? `/docs/${id}`, text: body.trim() };
}

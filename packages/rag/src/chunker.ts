import type { Chunk, SourceDocument } from "./types.ts";
import { slugify } from "./slug.ts";

// Sections are split by heading first, then long ones by paragraph and sentence with a
// small overlap. Sizes are in characters: a tokenizer would add a dependency for a rough limit.

export interface ChunkOptions {
  readonly maxChars?: number;
  readonly overlapChars?: number;
}

const DEFAULTS: Required<ChunkOptions> = { maxChars: 900, overlapChars: 150 };

interface Section {
  readonly path: readonly string[];
  readonly anchor: string;
  readonly body: string;
}

function splitSections(doc: SourceDocument): Section[] {
  const sections: Section[] = [];
  const stack: Array<{ level: number; title: string }> = [];
  let current: { path: string[]; anchor: string; lines: string[] } = { path: [], anchor: "intro", lines: [] };
  let inFence = false;

  const flush = (): void => {
    const body = current.lines.join("\n").trim();
    if (body.length > 0) sections.push({ path: current.path, anchor: current.anchor, body });
  };

  for (const line of doc.text.split("\n")) {
    // A "# comment" inside a code fence is code, not a heading.
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const heading = inFence ? null : /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!heading) {
      current.lines.push(line);
      continue;
    }
    flush();
    const level = heading[1]?.length ?? 1;
    const title = heading[2] ?? "";
    while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop();
    stack.push({ level, title });
    current = { path: stack.map((h) => h.title), anchor: slugify(title), lines: [] };
  }
  flush();
  return sections;
}

function toUnits(text: string, max: number): string[] {
  const units: string[] = [];
  for (const paragraph of text.split(/\n\s*\n/)) {
    const para = paragraph.trim();
    if (para.length <= max) {
      if (para.length > 0) units.push(para);
      continue;
    }
    for (const sentence of para.split(/(?<=[.!?])\s+/)) {
      if (sentence.length <= max) {
        units.push(sentence);
        continue;
      }
      // A run with no sentence break at all (a long table row) is cut by length.
      for (let i = 0; i < sentence.length; i += max) units.push(sentence.slice(i, i + max));
    }
  }
  return units;
}

function overlapTail(text: string, n: number): string {
  if (n <= 0 || text.length <= n) return "";
  const tail = text.slice(text.length - n);
  const space = tail.search(/\s/);
  return space === -1 ? tail : tail.slice(space + 1);
}

function packWindows(text: string, max: number, overlap: number): string[] {
  const windows: string[] = [];
  let current = "";
  for (const unit of toUnits(text, max)) {
    const joined = current.length > 0 ? `${current}\n\n${unit}` : unit;
    if (joined.length <= max) {
      current = joined;
      continue;
    }
    windows.push(current);
    const carry = overlapTail(current, overlap);
    current = carry.length > 0 && carry.length + unit.length + 2 <= max ? `${carry}\n\n${unit}` : unit;
  }
  if (current.length > 0) windows.push(current);
  return windows;
}

// Repeated headings and split sections get -2, -3 suffixes so every chunk id is unique.
export function chunkDocument(doc: SourceDocument, options: ChunkOptions = {}): Chunk[] {
  const { maxChars, overlapChars } = { ...DEFAULTS, ...options };
  const chunks: Chunk[] = [];
  const used = new Map<string, number>();

  for (const section of splitSections(doc)) {
    for (const text of packWindows(section.body, maxChars, overlapChars)) {
      const count = (used.get(section.anchor) ?? 0) + 1;
      used.set(section.anchor, count);
      const anchor = count === 1 ? section.anchor : `${section.anchor}-${count}`;
      chunks.push({
        id: `${doc.id}#${anchor}`,
        docId: doc.id,
        docTitle: doc.title,
        headingPath: section.path,
        url: `${doc.url}#${anchor}`,
        text,
      });
    }
  }
  return chunks;
}

export function chunkDocuments(docs: readonly SourceDocument[], options: ChunkOptions = {}): Chunk[] {
  return docs.flatMap((doc) => chunkDocument(doc, options));
}

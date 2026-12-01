/**
 * Cuts a document into passages that can be cited.
 *
 * Two rules, in order:
 *  1. Split by heading. Each section keeps its heading path ("Returns > Refund window"),
 *     so an answer can say where in the document a passage came from.
 *  2. A section longer than `maxChars` is split again by paragraph, then by sentence,
 *     with `overlapChars` of text repeated at each cut. The repeat keeps a sentence that
 *     straddles a cut from losing its context in both halves.
 *
 * Passage sizes are measured in characters, not tokens: it needs no tokenizer and the
 * limit is a rough guide, not a hard model limit.
 */
import type { Chunk, SourceDocument } from "./types.ts";
import { slugify } from "./slug.ts";

export interface ChunkOptions {
  /** Longest passage, in characters, before a section is split further. */
  readonly maxChars?: number;
  /** Characters repeated from the end of one passage at the start of the next. */
  readonly overlapChars?: number;
}

const DEFAULTS: Required<ChunkOptions> = { maxChars: 900, overlapChars: 150 };

/** A heading-delimited part of a document before it is size-limited. */
interface Section {
  readonly path: readonly string[];
  readonly anchor: string;
  readonly body: string;
}

/** Splits a document into heading sections. Fenced code blocks are skipped so `# comment` in code is not a heading. */
function splitSections(doc: SourceDocument): Section[] {
  const sections: Section[] = [];
  // Stack of headings above the current line, used to build each section's path.
  const stack: Array<{ level: number; title: string }> = [];
  let current: { path: string[]; anchor: string; lines: string[] } = { path: [], anchor: "intro", lines: [] };
  let inFence = false;

  const flush = (): void => {
    const body = current.lines.join("\n").trim();
    if (body.length > 0) sections.push({ path: current.path, anchor: current.anchor, body });
  };

  for (const line of doc.text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const heading = inFence ? null : /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1]?.length ?? 1;
      const title = heading[2] ?? "";
      // A heading closes every deeper or equal heading above it, so "## B" after "## A" replaces A.
      while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop();
      stack.push({ level, title });
      current = { path: stack.map((h) => h.title), anchor: slugify(title), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  flush();
  return sections;
}

/** Breaks text into units no longer than `max`: paragraphs first, then sentences, then a hard cut. */
function toUnits(text: string, max: number): string[] {
  const units: string[] = [];
  for (const paragraph of text.split(/\n\s*\n/)) {
    const para = paragraph.trim();
    if (para.length === 0) continue;
    if (para.length <= max) {
      units.push(para);
      continue;
    }
    for (const sentence of para.split(/(?<=[.!?])\s+/)) {
      if (sentence.length <= max) {
        units.push(sentence);
        continue;
      }
      // A single run with no sentence breaks (a long table or code line) is cut by length.
      for (let i = 0; i < sentence.length; i += max) units.push(sentence.slice(i, i + max));
    }
  }
  return units;
}

/** The last `n` characters of `text`, moved forward to a word boundary so no word is cut in half. */
function overlapTail(text: string, n: number): string {
  if (n <= 0 || text.length <= n) return "";
  const tail = text.slice(text.length - n);
  const space = tail.search(/\s/);
  return space === -1 ? tail : tail.slice(space + 1);
}

/** Packs units into windows of at most `max` characters, repeating `overlap` characters between windows. */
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
    // Drop the carried text if it would push the next window over the limit.
    current = carry.length > 0 && carry.length + unit.length + 2 <= max ? `${carry}\n\n${unit}` : unit;
  }
  if (current.length > 0) windows.push(current);
  return windows;
}

/**
 * Cuts one document into chunks. Chunk ids are `<doc id>#<anchor>`; when two sections
 * share a heading, or one section is cut into several passages, later ones get `-2`, `-3`
 * so every id in the corpus is unique.
 */
export function chunkDocument(doc: SourceDocument, options: ChunkOptions = {}): Chunk[] {
  const { maxChars, overlapChars } = { ...DEFAULTS, ...options };
  const chunks: Chunk[] = [];
  const used = new Map<string, number>();

  const uniqueAnchor = (anchor: string): string => {
    const count = (used.get(anchor) ?? 0) + 1;
    used.set(anchor, count);
    return count === 1 ? anchor : `${anchor}-${count}`;
  };

  for (const section of splitSections(doc)) {
    for (const text of packWindows(section.body, maxChars, overlapChars)) {
      const anchor = uniqueAnchor(section.anchor);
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

/** Cuts every document in a corpus. Ids stay unique because each document id is unique. */
export function chunkDocuments(docs: readonly SourceDocument[], options: ChunkOptions = {}): Chunk[] {
  return docs.flatMap((doc) => chunkDocument(doc, options));
}

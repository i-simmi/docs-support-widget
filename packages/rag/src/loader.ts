/**
 * Reads a folder of Markdown or plain-text files into SourceDocuments.
 *
 * Only this module touches the file system; everything else in the package works on
 * strings. Files are read in name order so the corpus, and therefore the index, is the
 * same on every machine.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SourceDocument } from "./types.ts";
import { parseDocument } from "./document.ts";

/** Reads every `.md`, `.markdown` and `.txt` file directly inside `dir` (not recursively). */
export async function loadDocuments(dir: string): Promise<SourceDocument[]> {
  const names = (await readdir(dir)).filter((n) => /\.(md|markdown|txt)$/i.test(n)).sort();
  const docs: SourceDocument[] = [];
  for (const name of names) {
    const raw = await readFile(path.join(dir, name), "utf8");
    docs.push(parseDocument(name, raw));
  }
  return docs;
}

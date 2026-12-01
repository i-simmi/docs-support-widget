import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SourceDocument } from "./types.ts";
import { parseDocument } from "./document.ts";

// Sorted so the corpus, and therefore the index, is the same on every machine.
export async function loadDocuments(dir: string): Promise<SourceDocument[]> {
  const names = (await readdir(dir)).filter((n) => /\.(md|markdown|txt)$/i.test(n)).sort();
  return Promise.all(
    names.map(async (name) => parseDocument(name, await readFile(path.join(dir, name), "utf8"))),
  );
}

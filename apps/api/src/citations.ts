import type { Chunk } from "@docs-support/rag";

// The model is told to cite passages as [n]. The server does not trust that: every marker
// must point at a passage that was actually supplied, or the whole answer is dropped.
// Markers are then renumbered in order of first use, so the citation list reads 1, 2, 3.

export type CitationCheck =
  | { readonly ok: true; readonly text: string; readonly passageNumbers: readonly number[] }
  | { readonly ok: false; readonly reason: "no-citations" | "unknown-passage" };

const MARKER = /\[(\d{1,2})\]/g;

export function checkCitations(text: string, passageCount: number): CitationCheck {
  const found = [...text.matchAll(MARKER)].map((m) => Number(m[1]));
  if (found.length === 0) return { ok: false, reason: "no-citations" };
  if (found.some((n) => n < 1 || n > passageCount)) return { ok: false, reason: "unknown-passage" };

  const passageNumbers: number[] = [];
  for (const n of found) if (!passageNumbers.includes(n)) passageNumbers.push(n);
  const renumber = new Map(passageNumbers.map((n, i) => [n, i + 1] as const));
  const rewritten = text.replace(
    MARKER,
    (_match, digits: string) => `[${renumber.get(Number(digits)) ?? 0}]`,
  );
  return { ok: true, text: rewritten, passageNumbers };
}

// A document whose first heading repeats its title would otherwise read "Returns: Returns > Refund window".
export function chunkTitle(chunk: Chunk): string {
  const headings = chunk.headingPath[0] === chunk.docTitle ? chunk.headingPath.slice(1) : chunk.headingPath;
  return headings.length > 0 ? `${chunk.docTitle}: ${headings.join(" > ")}` : chunk.docTitle;
}

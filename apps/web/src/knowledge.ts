import { parseDocument, type SourceDocument } from "@docs-support/rag/browser";

// The knowledge folder is bundled at build time. Changing a document here needs a rebuild, but the
// API reads the same files at runtime, so the widget and the demo pages always cite the same text.
const sources = import.meta.glob<string>("../../../knowledge/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

export const documents: readonly SourceDocument[] = Object.entries(sources).map(([path, raw]) =>
  parseDocument(path.slice(path.lastIndexOf("/") + 1), raw),
);

export function findDocument(slug: string): SourceDocument | undefined {
  return documents.find((doc) => doc.id === slug);
}

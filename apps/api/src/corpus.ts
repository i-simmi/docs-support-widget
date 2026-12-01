import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { chunkDocuments, loadDocuments, Retriever, type Chunk, type Embedder } from "@docs-support/rag";

const siteSchema = z.object({
  title: z.string().min(1),
  greeting: z.string().min(1),
  suggestedQuestions: z.array(z.string().min(1)).max(6),
});

export type SiteConfig = z.infer<typeof siteSchema>;

export interface Snapshot {
  readonly retriever: Retriever;
  readonly site: SiteConfig;
  readonly documentCount: number;
  readonly chunkCount: number;
  readonly loadedAt: Date;
}

export interface LoadOptions {
  readonly knowledgeDir: string;
  readonly embedder?: Embedder;
  readonly minLexicalScore: number;
  readonly minSimilarity: number;
}

/** Reads `knowledge/`: the documents, and `site.json` for the widget's title, greeting and suggestions. */
export async function loadSnapshot(options: LoadOptions): Promise<Snapshot> {
  const docs = await loadDocuments(options.knowledgeDir);
  const chunks: Chunk[] = chunkDocuments(docs);
  const retriever = await Retriever.build(chunks, {
    embedder: options.embedder,
    minLexicalScore: options.minLexicalScore,
    minSimilarity: options.minSimilarity,
  });
  const site = siteSchema.parse(
    JSON.parse(await readFile(path.join(options.knowledgeDir, "site.json"), "utf8")),
  );
  return { retriever, site, documentCount: docs.length, chunkCount: chunks.length, loadedAt: new Date() };
}

/**
 * Holds the current snapshot. A reindex builds a new one and swaps it in, so a request
 * in flight keeps the index it started with.
 */
export class Corpus {
  private snapshot: Snapshot;

  constructor(
    initial: Snapshot,
    private readonly loader: () => Promise<Snapshot>,
  ) {
    this.snapshot = initial;
  }

  current(): Snapshot {
    return this.snapshot;
  }

  async reload(): Promise<Snapshot> {
    this.snapshot = await this.loader();
    return this.snapshot;
  }
}

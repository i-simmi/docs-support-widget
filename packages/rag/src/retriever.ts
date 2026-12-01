import { Bm25Index } from "./bm25.ts";
import { VectorIndex, type Embedder } from "./embedding.ts";
import { reciprocalRankFusion } from "./fusion.ts";
import type { Chunk } from "./types.ts";

export interface RetrieverOptions {
  readonly embedder?: Embedder;
  /**
   * Best BM25 score needed for "found". One shared content word scores roughly 0.9 to 3
   * depending on corpus size, so 0.5 means one shared word is enough. A question with no
   * shared content word scores 0 and is refused.
   */
  readonly minLexicalScore?: number;
  /** Best cosine similarity needed for "found" when embeddings are on. */
  readonly minSimilarity?: number;
  readonly candidates?: number;
}

export interface Passage {
  readonly chunk: Chunk;
  readonly fusedScore: number;
  readonly lexicalScore: number;
  readonly similarity?: number;
}

export interface Retrieval {
  readonly found: boolean;
  readonly passages: readonly Passage[];
  readonly bestLexicalScore: number;
  readonly bestSimilarity?: number;
}

export class Retriever {
  private constructor(
    private readonly chunks: ReadonlyMap<string, Chunk>,
    private readonly lexical: Bm25Index,
    private readonly vectors: VectorIndex | null,
    private readonly embedder: Embedder | undefined,
    private readonly minLexicalScore: number,
    private readonly minSimilarity: number,
    private readonly candidates: number,
  ) {}

  static async build(chunks: readonly Chunk[], options: RetrieverOptions = {}): Promise<Retriever> {
    const lexical = new Bm25Index(
      chunks.map((c) => ({ id: c.id, text: `${c.docTitle} ${c.headingPath.join(" ")} ${c.text}` })),
    );
    // Each chunk is embedded once here, so a question only costs one query embedding.
    let vectors: VectorIndex | null = null;
    if (options.embedder) {
      const embedded = await options.embedder.embed(
        chunks.map((c) => `${c.headingPath.join(" ")}\n${c.text}`),
      );
      vectors = new VectorIndex(chunks.map((c, i) => ({ id: c.id, vector: embedded[i] ?? [] })));
    }
    return new Retriever(
      new Map(chunks.map((c) => [c.id, c])),
      lexical,
      vectors,
      options.embedder,
      options.minLexicalScore ?? 0.5,
      options.minSimilarity ?? 0.5,
      options.candidates ?? 20,
    );
  }

  async search(query: string, topK = 4): Promise<Retrieval> {
    const lexicalHits = this.lexical.search(query, this.candidates);
    const lexicalScores = new Map(lexicalHits.map((h) => [h.id, h.score]));
    const bestLexicalScore = lexicalHits[0]?.score ?? 0;

    let similarities = new Map<string, number>();
    let bestSimilarity: number | undefined;
    const rankings: string[][] = [lexicalHits.map((h) => h.id)];
    if (this.vectors && this.embedder) {
      const [queryVector] = await this.embedder.embed([query]);
      if (queryVector) {
        const vectorHits = this.vectors.search(queryVector, this.candidates);
        similarities = new Map(vectorHits.map((h) => [h.id, h.similarity]));
        bestSimilarity = vectorHits[0]?.similarity ?? 0;
        rankings.push(vectorHits.map((h) => h.id));
      }
    }

    const found =
      bestLexicalScore >= this.minLexicalScore ||
      (bestSimilarity !== undefined && bestSimilarity >= this.minSimilarity);
    if (!found) return { found: false, passages: [], bestLexicalScore, bestSimilarity };

    const passages: Passage[] = [];
    for (const { id, score } of reciprocalRankFusion(rankings).slice(0, topK)) {
      const chunk = this.chunks.get(id);
      if (chunk) {
        passages.push({
          chunk,
          fusedScore: score,
          lexicalScore: lexicalScores.get(id) ?? 0,
          similarity: similarities.get(id),
        });
      }
    }
    return { found: true, passages, bestLexicalScore, bestSimilarity };
  }
}

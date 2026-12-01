/**
 * The retrieval facade the API uses: find the passages for a question, and decide whether
 * the documents answer it at all.
 *
 * Two signals:
 *  - lexical: BM25 over the passage text (always on);
 *  - semantic: cosine similarity of embeddings (only when an Embedder is supplied).
 * When both are on, their rankings are fused with reciprocal rank fusion.
 *
 * The relevance threshold decides "found". A passage is relevant enough when the best
 * BM25 score reaches `minLexicalScore`, or, with embeddings on, the best cosine similarity
 * reaches `minSimilarity`. Below both, `found` is false, no passages are returned, and the
 * API must not call the model: it hands the question to a person instead of guessing.
 */
import { Bm25Index } from "./bm25.ts";
import { VectorIndex, type Embedder } from "./embedding.ts";
import { reciprocalRankFusion } from "./fusion.ts";
import type { Chunk } from "./types.ts";

export interface RetrieverOptions {
  /** Optional semantic signal. Without it retrieval is BM25 only. */
  readonly embedder?: Embedder;
  /**
   * Lowest acceptable best BM25 score. One shared content word in a short passage scores
   * roughly 0.9 to 3 depending on corpus size. The default of 0.5 therefore means "one
   * shared content word is enough", and a question with no shared content words scores 0
   * and is refused. Raise it to demand more overlap.
   */
  readonly minLexicalScore?: number;
  /** Lowest acceptable best cosine similarity when embeddings are on. */
  readonly minSimilarity?: number;
  /** How many candidates each signal contributes before fusion. */
  readonly candidates?: number;
}

export interface Passage {
  readonly chunk: Chunk;
  /** Position-based fused score; larger is better. Only meaningful for ordering. */
  readonly fusedScore: number;
  /** BM25 score, 0 when the lexical signal did not return this passage. */
  readonly lexicalScore: number;
  /** Cosine similarity, undefined when embeddings are off. */
  readonly similarity?: number;
}

export interface Retrieval {
  /** True when the best passage clears the relevance threshold. */
  readonly found: boolean;
  /** Best passages first, at most `topK`. Empty when `found` is false. */
  readonly passages: readonly Passage[];
  readonly bestLexicalScore: number;
  readonly bestSimilarity?: number;
}

const DEFAULTS = { minLexicalScore: 0.5, minSimilarity: 0.5, candidates: 20 } as const;

/** Holds a built index over a corpus of chunks. Build with `Retriever.build`, then call `search`. */
export class Retriever {
  private constructor(
    private readonly chunks: ReadonlyMap<string, Chunk>,
    private readonly lexical: Bm25Index,
    private readonly vectors: VectorIndex | null,
    private readonly embedder: Embedder | null,
    private readonly options: Required<Omit<RetrieverOptions, "embedder">>,
  ) {}

  /**
   * Indexes the chunks. When an embedder is given, every chunk is embedded once here, so
   * questions only pay for one query embedding.
   */
  static async build(chunks: readonly Chunk[], options: RetrieverOptions = {}): Promise<Retriever> {
    const resolved = {
      minLexicalScore: options.minLexicalScore ?? DEFAULTS.minLexicalScore,
      minSimilarity: options.minSimilarity ?? DEFAULTS.minSimilarity,
      candidates: options.candidates ?? DEFAULTS.candidates,
    };
    const byId = new Map(chunks.map((c) => [c.id, c] as const));
    const lexical = new Bm25Index(chunks.map((c) => ({ id: c.id, text: `${c.docTitle} ${c.headingPath.join(" ")} ${c.text}` })));
    let vectors: VectorIndex | null = null;
    if (options.embedder) {
      const embedded = await options.embedder.embed(chunks.map((c) => `${c.headingPath.join(" ")}\n${c.text}`));
      vectors = new VectorIndex(chunks.map((c, i) => ({ id: c.id, vector: embedded[i] ?? [] })));
    }
    return new Retriever(byId, lexical, vectors, options.embedder ?? null, resolved);
  }

  /** Name of the semantic signal in use, or `null` when retrieval is lexical only. */
  get embedderName(): string | null {
    return this.embedder?.name ?? null;
  }

  /** Finds the passages for `query` and reports whether the corpus answers it at all. */
  async search(query: string, topK = 4): Promise<Retrieval> {
    const lexicalHits = this.lexical.search(query, this.options.candidates);
    const lexicalScores = new Map(lexicalHits.map((h) => [h.id, h.score] as const));
    const bestLexicalScore = lexicalHits[0]?.score ?? 0;

    let similarities = new Map<string, number>();
    let bestSimilarity: number | undefined;
    const rankings: string[][] = [lexicalHits.map((h) => h.id)];
    if (this.vectors && this.embedder) {
      const [queryVector] = await this.embedder.embed([query]);
      if (queryVector) {
        const vectorHits = this.vectors.search(queryVector, this.options.candidates);
        similarities = new Map(vectorHits.map((h) => [h.id, h.similarity] as const));
        bestSimilarity = vectorHits[0]?.similarity ?? 0;
        rankings.push(vectorHits.map((h) => h.id));
      }
    }

    const found =
      bestLexicalScore >= this.options.minLexicalScore ||
      (bestSimilarity !== undefined && bestSimilarity >= this.options.minSimilarity);
    if (!found) return { found: false, passages: [], bestLexicalScore, bestSimilarity };

    const passages: Passage[] = [];
    for (const { id, score } of reciprocalRankFusion(rankings).slice(0, topK)) {
      const chunk = this.chunks.get(id);
      if (!chunk) continue;
      passages.push({
        chunk,
        fusedScore: score,
        lexicalScore: lexicalScores.get(id) ?? 0,
        similarity: similarities.get(id),
      });
    }
    return { found: true, passages, bestLexicalScore, bestSimilarity };
  }
}

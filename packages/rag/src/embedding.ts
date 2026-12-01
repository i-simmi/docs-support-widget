// The core never imports a model library. The API passes in an Embedder, so the whole
// retrieval path can be tested with a fake one and no download.
export interface Embedder {
  readonly name: string;
  embed(texts: readonly string[]): Promise<number[][]>;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

// A linear scan. Fine for the few thousand passages a small site has; an ANN index would
// be the next step if a corpus grew well past that.
export class VectorIndex {
  constructor(
    private readonly entries: ReadonlyArray<{ readonly id: string; readonly vector: readonly number[] }>,
  ) {}

  search(query: readonly number[], limit: number): Array<{ id: string; similarity: number }> {
    return this.entries
      .map((entry) => ({ id: entry.id, similarity: cosine(query, entry.vector) }))
      .sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id))
      .slice(0, limit);
  }
}

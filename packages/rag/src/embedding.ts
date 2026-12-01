/**
 * The embedding interface and the vector search that sits on top of it.
 *
 * An Embedder turns text into a list of numbers (a vector) so that passages with similar
 * meaning end up with vectors pointing in similar directions. The core never imports a
 * model library: the API decides which Embedder to pass in (a local model, or the fake
 * one used in tests). Keeping that choice outside the package is what lets the whole
 * retrieval path be unit tested without downloading anything.
 */

/** Turns texts into vectors. One vector per input text, in the same order. */
export interface Embedder {
  /** Short label for logs and the README, for example `local:all-MiniLM-L6-v2`. */
  readonly name: string;
  embed(texts: readonly string[]): Promise<number[][]>;
}

/**
 * Cosine similarity: the cosine of the angle between two vectors, from -1 to 1.
 * 1 means the same direction (same meaning), 0 means unrelated, -1 means opposite.
 * Returns 0 for a zero-length vector instead of dividing by zero.
 */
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

/** A vector search over a fixed set of passages, scanning every vector (fine for a few thousand passages). */
export class VectorIndex {
  constructor(private readonly entries: ReadonlyArray<{ readonly id: string; readonly vector: readonly number[] }>) {}

  /** The `limit` passages whose vectors are closest to `query`, best first, ties broken by id. */
  search(query: readonly number[], limit: number): Array<{ id: string; similarity: number }> {
    return this.entries
      .map((entry) => ({ id: entry.id, similarity: cosine(query, entry.vector) }))
      .sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id))
      .slice(0, limit);
  }
}

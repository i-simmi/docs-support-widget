/**
 * A lexical search index written by hand, using the BM25 ranking formula.
 *
 * BM25 scores how well a passage matches a query by counting the query's words in the
 * passage, with three corrections:
 *
 *   score(D, Q) = sum over query terms t of:
 *       idf(t) * f(t, D) * (k1 + 1) / ( f(t, D) + k1 * (1 - b + b * |D| / avgdl) )
 *
 *   idf(t)  = ln( (N - df(t) + 0.5) / (df(t) + 0.5) + 1 )
 *             A word found in few passages is worth more than a word found in many.
 *             The "+ 1" inside the log keeps the value positive for very common words.
 *   f(t, D) = how often the term appears in passage D (term frequency).
 *             The fraction saturates: the 10th mention adds much less than the 1st,
 *             which stops a repetitive passage from winning on repetition alone.
 *   |D|     = the passage length in terms; avgdl is the average over the corpus.
 *             A long passage is penalised, because it contains more words by chance.
 *   k1 = 1.5 controls saturation; b = 0.75 controls the length penalty.
 *     These are the values the original authors recommended and most engines use.
 *
 * Only passages that share at least one query term get a score, so the index can be
 * queried in time proportional to the postings of the query terms, not the whole corpus.
 */
import { tokenize } from "./tokenize.ts";

export interface IndexedText {
  readonly id: string;
  readonly text: string;
}

export interface Bm25Hit {
  readonly id: string;
  readonly score: number;
}

export interface Bm25Options {
  /** Term-frequency saturation. Higher values reward repeated words more. */
  readonly k1?: number;
  /** Length normalisation, from 0 (ignore length) to 1 (full penalty). */
  readonly b?: number;
}

/** One entry in a term's posting list: which passage it is in and how often the term occurs there. */
interface Posting {
  readonly doc: number;
  readonly tf: number;
}

/** A BM25 index over a fixed set of passages. Build it once; query it many times. */
export class Bm25Index {
  private readonly ids: readonly string[];
  private readonly lengths: readonly number[];
  private readonly averageLength: number;
  private readonly postings = new Map<string, Posting[]>();
  private readonly k1: number;
  private readonly b: number;

  constructor(items: readonly IndexedText[], options: Bm25Options = {}) {
    this.k1 = options.k1 ?? 1.5;
    this.b = options.b ?? 0.75;
    this.ids = items.map((item) => item.id);

    const lengths: number[] = [];
    items.forEach((item, doc) => {
      const terms = tokenize(item.text);
      lengths.push(terms.length);
      const counts = new Map<string, number>();
      for (const term of terms) counts.set(term, (counts.get(term) ?? 0) + 1);
      for (const [term, tf] of counts) {
        const list = this.postings.get(term) ?? [];
        list.push({ doc, tf });
        this.postings.set(term, list);
      }
    });
    this.lengths = lengths;
    const total = lengths.reduce((sum, n) => sum + n, 0);
    this.averageLength = items.length > 0 ? total / items.length : 0;
  }

  /** Number of passages in the index. */
  get size(): number {
    return this.ids.length;
  }

  /**
   * Ranks passages for `query`, best first. Ties are broken by id so the order is the same
   * on every run. Passages with no shared term are not returned.
   */
  search(query: string, limit = 10): Bm25Hit[] {
    const scores = new Map<number, number>();
    const n = this.ids.length;
    // Each distinct query term counts once, however often it is typed.
    for (const term of new Set(tokenize(query))) {
      const list = this.postings.get(term);
      if (!list) continue;
      const df = list.length;
      const idf = Math.log((n - df + 0.5) / (df + 0.5) + 1);
      for (const { doc, tf } of list) {
        const len = this.lengths[doc] ?? 0;
        const norm = this.k1 * (1 - this.b + (this.b * len) / (this.averageLength || 1));
        const part = (idf * tf * (this.k1 + 1)) / (tf + norm);
        scores.set(doc, (scores.get(doc) ?? 0) + part);
      }
    }
    return [...scores.entries()]
      .map(([doc, score]) => ({ id: this.ids[doc] ?? "", score }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);
  }
}

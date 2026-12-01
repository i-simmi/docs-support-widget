import { tokenize } from "./tokenize.ts";

// BM25 (Robertson and Zaragoza, "The Probabilistic Relevance Framework", 2009) scores a passage
// D for a query Q as the sum over query terms t of:
//
//   idf(t) * f(t, D) * (k1 + 1) / (f(t, D) + k1 * (1 - b + b * |D| / avgdl))
//
// idf(t) = ln((N - df + 0.5) / (df + 0.5) + 1): a word found in few passages is worth more.
// f(t, D) saturates: the tenth mention of a word adds much less than the first.
// |D| / avgdl penalises long passages, which contain more words by chance.
// k1 = 1.5 and b = 0.75 are the usual defaults. Only passages sharing a query term are scored,
// so a query walks the posting lists of its own terms, not the whole corpus.

export interface IndexedText {
  readonly id: string;
  readonly text: string;
}

export interface Bm25Hit {
  readonly id: string;
  readonly score: number;
}

interface Posting {
  readonly doc: number;
  readonly tf: number;
}

export class Bm25Index {
  private readonly ids: readonly string[];
  private readonly lengths: readonly number[];
  private readonly averageLength: number;
  private readonly postings = new Map<string, Posting[]>();

  constructor(
    items: readonly IndexedText[],
    private readonly k1 = 1.5,
    private readonly b = 0.75,
  ) {
    this.ids = items.map((item) => item.id);
    this.lengths = items.map((item, doc) => {
      const terms = tokenize(item.text);
      const counts = new Map<string, number>();
      for (const term of terms) counts.set(term, (counts.get(term) ?? 0) + 1);
      for (const [term, tf] of counts) {
        this.postings.set(term, [...(this.postings.get(term) ?? []), { doc, tf }]);
      }
      return terms.length;
    });
    const total = this.lengths.reduce((sum, n) => sum + n, 0);
    this.averageLength = items.length > 0 ? total / items.length : 0;
  }

  /** Best first; ties are broken by id so the order is stable between runs. */
  search(query: string, limit = 10): Bm25Hit[] {
    const scores = new Map<number, number>();
    const n = this.ids.length;
    for (const term of new Set(tokenize(query))) {
      const list = this.postings.get(term);
      if (!list) continue;
      const df = list.length;
      const idf = Math.log((n - df + 0.5) / (df + 0.5) + 1);
      for (const { doc, tf } of list) {
        const norm = this.k1 * (1 - this.b + (this.b * (this.lengths[doc] ?? 0)) / (this.averageLength || 1));
        scores.set(doc, (scores.get(doc) ?? 0) + (idf * tf * (this.k1 + 1)) / (tf + norm));
      }
    }
    return [...scores.entries()]
      .map(([doc, score]) => ({ id: this.ids[doc] ?? "", score }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);
  }
}

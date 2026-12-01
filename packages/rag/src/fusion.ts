/**
 * Reciprocal rank fusion (RRF): merges several ranked lists into one.
 *
 *   fused(d) = sum over lists L containing d of  1 / (k + rank_L(d))
 *
 * rank_L(d) is the 1-based position of passage d in list L, and k = 60 is the constant from
 * the original paper (Cormack, Clarke and Buettcher, 2009). The formula only looks at
 * positions, never at raw scores, so BM25 scores (unbounded) and cosine similarities
 * (between -1 and 1) can be combined without normalising either of them. A passage that
 * is near the top of both lists wins; a passage that is top of only one list still ranks
 * well. The constant k stops the first position from dominating: rank 1 and rank 2 differ
 * by only a few percent.
 */

/** Default smoothing constant from the RRF paper. */
export const RRF_K = 60;

/**
 * Fuses ranked lists of ids (best first). Returns every id seen in any list, best fused
 * score first, ties broken by id so the output is deterministic.
 */
export function reciprocalRankFusion(rankings: readonly (readonly string[])[], k = RRF_K): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
    });
  }
  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

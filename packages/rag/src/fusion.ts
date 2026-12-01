// Reciprocal rank fusion: fused(d) = sum over lists of 1 / (k + rank(d)), k = 60 from
// Cormack, Clarke and Buettcher (SIGIR 2009). Only positions are used, so BM25 scores
// (unbounded) and cosine values (-1 to 1) can be merged without normalising either.
const RRF_K = 60;

export function reciprocalRankFusion(
  rankings: readonly (readonly string[])[],
): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (RRF_K + index + 1));
    });
  }
  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

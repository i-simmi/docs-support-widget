import { describe, expect, it } from "vitest";
import { cosine, VectorIndex, type Embedder } from "../src/embedding.ts";
import { reciprocalRankFusion } from "../src/fusion.ts";
import { Retriever } from "../src/retriever.ts";
import type { Chunk } from "../src/types.ts";

/**
 * A stand-in embedder with no model. Each word maps to one "concept" axis, and synonyms share
 * an axis. That lets the vector path be tested for real: a question can match a passage with
 * no word in common. Nothing is downloaded and nothing touches the network.
 */
const CONCEPTS: Record<string, number> = {
  refund: 0, refunds: 0, reimburse: 0, "money-back": 0,
  shipping: 1, ship: 1, delivery: 1, post: 1,
  hours: 2, open: 2, closing: 2,
};

class ConceptEmbedder implements Embedder {
  readonly name = "test:concepts";
  embed(texts: readonly string[]): Promise<number[][]> {
    return Promise.resolve(texts.map((text) => {
      const vector = new Array<number>(3).fill(0);
      for (const word of text.toLowerCase().split(/[^a-z-]+/)) {
        const axis = CONCEPTS[word];
        if (axis !== undefined) vector[axis] = (vector[axis] ?? 0) + 1;
      }
      return vector;
    }));
  }
}

const chunk = (id: string, text: string, headingPath: string[] = []): Chunk => ({
  id,
  docId: id.split("#")[0] ?? id,
  docTitle: "Shop",
  headingPath,
  url: `/docs/${id}`,
  text,
});

const corpus: Chunk[] = [
  chunk("returns#refund", "Refunds arrive within five working days of the return."),
  chunk("shipping#delivery", "Delivery is free above 50 pounds. We post every weekday."),
  chunk("hours#week", "The shop is open Monday to Saturday."),
];

describe("reciprocalRankFusion", () => {
  it("scores each id by 1 / (k + rank) summed over the lists", () => {
    // a is rank 1 in the first list and rank 2 in the second: 1/61 + 1/62.
    const fused = reciprocalRankFusion([["a", "b", "c"], ["c", "a", "d"]], 60);
    const a = fused.find((f) => f.id === "a")?.score ?? 0;
    expect(a).toBeCloseTo(1 / 61 + 1 / 62, 10);
    expect(fused.map((f) => f.id)).toEqual(["a", "c", "b", "d"]);
  });

  it("uses positions only, so ties in position give the same order every time", () => {
    // Only positions are used, so the same ranking gives the same fused order.
    const first = reciprocalRankFusion([["x", "y"], ["y", "x"]]);
    expect(first.map((f) => f.id)).toEqual(["x", "y"]);
  });
});

describe("cosine", () => {
  it("is 1 for the same direction, 0 for orthogonal vectors, and 0 for a zero vector", () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1, 10);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
});

describe("VectorIndex", () => {
  it("returns the nearest vectors first", () => {
    const index = new VectorIndex([
      { id: "near", vector: [1, 0] },
      { id: "far", vector: [0, 1] },
    ]);
    expect(index.search([0.9, 0.1], 1)[0]?.id).toBe("near");
  });
});

describe("Retriever (lexical only)", () => {
  it("finds the passage that shares words with the question", async () => {
    const retriever = await Retriever.build(corpus);
    const result = await retriever.search("how long does a refund take");
    expect(result.found).toBe(true);
    expect(result.passages[0]?.chunk.id).toBe("returns#refund");
    expect(result.passages[0]?.similarity).toBeUndefined();
  });

  it("reports not found, with no passages, when nothing relevant is indexed", async () => {
    const retriever = await Retriever.build(corpus);
    const result = await retriever.search("do you sell helicopters");
    expect(result.found).toBe(false);
    expect(result.passages).toEqual([]);
  });

  it("respects topK", async () => {
    const retriever = await Retriever.build(corpus);
    const result = await retriever.search("shop open delivery refund", 2);
    expect(result.passages.length).toBeLessThanOrEqual(2);
  });
});

describe("Retriever (hybrid, with a fake embedder)", () => {
  it("finds a passage by meaning when no word is shared", async () => {
    // "reimburse" shares no word with the refund passage; the concept embedder links them.
    const lexicalOnly = await Retriever.build(corpus, { minLexicalScore: 100 });
    expect((await lexicalOnly.search("can you reimburse me")).found).toBe(false);

    const hybrid = await Retriever.build(corpus, { embedder: new ConceptEmbedder(), minLexicalScore: 100 });
    const result = await hybrid.search("can you reimburse me");
    expect(result.found).toBe(true);
    expect(result.passages[0]?.chunk.id).toBe("returns#refund");
    expect(result.passages[0]?.similarity).toBeGreaterThan(0.5);
    expect(hybrid.embedderName).toBe("test:concepts");
  });

  it("fuses both rankings so a passage that both signals rank high comes first", async () => {
    const retriever = await Retriever.build(corpus, { embedder: new ConceptEmbedder() });
    const result = await retriever.search("refund reimburse");
    expect(result.passages[0]?.chunk.id).toBe("returns#refund");
    expect(result.passages[0]?.lexicalScore).toBeGreaterThan(0);
    expect(result.passages[0]?.similarity).toBeGreaterThan(0);
  });

  it("refuses when the best similarity is below the threshold, even with some words shared", async () => {
    const retriever = await Retriever.build(corpus, {
      embedder: new ConceptEmbedder(),
      minLexicalScore: 100,
      minSimilarity: 0.99,
    });
    const result = await retriever.search("refund and shipping and hours");
    expect(result.found).toBe(false);
    expect(result.bestSimilarity).toBeDefined();
  });
});

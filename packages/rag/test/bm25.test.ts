import { describe, expect, it } from "vitest";
import { Bm25Index } from "../src/bm25.ts";
import { tokenize } from "../src/tokenize.ts";

describe("tokenize", () => {
  it("lowercases, removes accents and stop words, and folds plural s", () => {
    expect(tokenize("What is the Refund window for Café bikes?")).toEqual([
      "refund",
      "window",
      "cafe",
      "bike",
    ]);
  });

  it("keeps words that end in ss and short words", () => {
    expect(tokenize("the class is bus")).toEqual(["class", "bus"]);
  });
});

describe("Bm25Index", () => {
  const items = [
    { id: "refund", text: "Refunds go back to the original payment method within five days." },
    { id: "shipping", text: "We ship bikes within the UK. Shipping costs depend on the parcel weight." },
    { id: "hours", text: "The shop is open Monday to Saturday from nine in the morning." },
  ];

  it("ranks the passage that contains the query words first", () => {
    const hits = new Bm25Index(items).search("how long do refunds take");
    expect(hits[0]?.id).toBe("refund");
    expect(hits.map((h) => h.id)).not.toContain("hours");
  });

  it("matches plural and singular forms of a word", () => {
    const hits = new Bm25Index(items).search("refund");
    expect(hits[0]?.id).toBe("refund");
  });

  it("returns nothing when no query word appears in the corpus", () => {
    expect(new Bm25Index(items).search("helicopter lessons")).toEqual([]);
  });

  it("returns nothing for a query made only of stop words", () => {
    expect(new Bm25Index(items).search("what is the")).toEqual([]);
  });

  it("gives a rare word more weight than a common one", () => {
    const corpus = [
      { id: "a", text: "policy policy" },
      { id: "b", text: "policy" },
      { id: "c", text: "policy" },
      { id: "d", text: "warranty" },
    ];
    const index = new Bm25Index(corpus);
    const common = index.search("policy")[0]?.score ?? 0;
    const rare = index.search("warranty")[0]?.score ?? 0;
    expect(rare).toBeGreaterThan(common);
  });

  it("penalises a long passage that repeats a word no more than a short one", () => {
    const filler = " padding".repeat(40);
    const index = new Bm25Index([
      { id: "short", text: "returns accepted" },
      { id: "long", text: `returns accepted${filler}` },
      { id: "other", text: "unrelated words here" },
    ]);
    const hits = index.search("returns");
    expect(hits[0]?.id).toBe("short");
  });

  it("saturates term frequency: ten mentions score far less than ten times one mention", () => {
    const index = new Bm25Index([
      { id: "once", text: "refund policy text" },
      { id: "many", text: "refund refund refund refund refund refund refund refund refund refund" },
      { id: "filler", text: "unrelated words" },
    ]);
    const hits = new Map(index.search("refund").map((h) => [h.id, h.score]));
    expect((hits.get("many") ?? 0) / (hits.get("once") ?? 1)).toBeLessThan(3);
  });

  it("matches the hand-computed BM25 score for a two-document corpus", () => {
    // N = 2, df(refund) = 1, so idf = ln((2 - 1 + 0.5) / (1 + 0.5) + 1) = ln 2.
    // Passage A has 3 terms, passage B has 2, so avgdl = 2.5.
    // For A: tf = 2, K = 1.5 * (1 - 0.75 + 0.75 * 3 / 2.5) = 1.725,
    //        part = ln 2 * 2 * 2.5 / (2 + 1.725) = 0.9304.
    const index = new Bm25Index([
      { id: "A", text: "refund refund policy" },
      { id: "B", text: "shipping policy" },
    ]);
    const [top] = index.search("refund");
    expect(top?.id).toBe("A");
    expect(top?.score).toBeCloseTo(0.9304, 3);
  });

  it("breaks ties by id so results are deterministic", () => {
    const index = new Bm25Index([
      { id: "zeta", text: "gift card" },
      { id: "alpha", text: "gift card" },
    ]);
    expect(index.search("gift").map((h) => h.id)).toEqual(["alpha", "zeta"]);
  });
});

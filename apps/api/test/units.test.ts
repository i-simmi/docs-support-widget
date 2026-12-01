import { describe, expect, it } from "vitest";
import { checkCitations, chunkTitle } from "../src/citations.ts";
import { loadConfig } from "../src/config.ts";
import { RateLimiter, SpendTracker } from "../src/limits.ts";
import { SessionMemory } from "../src/memory.ts";
import { costUsd, MODEL_PRICES } from "../src/prices.ts";

describe("checkCitations", () => {
  it.each([
    ["a single valid marker", "Yes [1].", 2, true],
    ["a marker above the passage count", "Yes [3].", 2, false],
    ["a marker of zero", "Yes [0].", 2, false],
    ["no marker at all", "Yes.", 2, false],
  ])("handles %s", (_label, text, count, ok) => {
    expect(checkCitations(text, count).ok).toBe(ok);
  });

  it("renumbers in order of first use and lists each passage once", () => {
    const result = checkCitations("A [3]. B [1]. C [3].", 3);
    expect(result).toEqual({ ok: true, text: "A [1]. B [2]. C [1].", passageNumbers: [3, 1] });
  });
});

describe("chunkTitle", () => {
  const chunk = (docTitle: string, headingPath: string[]) => ({
    docTitle,
    headingPath,
    id: "x",
    docId: "x",
    url: "/x",
    text: "",
  });

  it("does not repeat the document title when the first heading is the same", () => {
    expect(chunkTitle(chunk("Returns", ["Returns", "Refund window"]))).toBe("Returns: Refund window");
  });

  it("uses the document title alone for an intro section", () => {
    expect(chunkTitle(chunk("Returns", []))).toBe("Returns");
  });
});

describe("loadConfig", () => {
  it("applies the defaults when the environment is empty", () => {
    const config = loadConfig({});
    expect(config.PORT).toBe(8787);
    expect(config.ANTHROPIC_MODEL).toBe("claude-haiku-5-5");
    expect(config.DAILY_SPEND_CAP_USD).toBe(1);
  });

  it("treats an empty value as not set, so a blank line in .env is harmless", () => {
    const config = loadConfig({ ADMIN_TOKEN: "", ANTHROPIC_API_KEY: "" });
    expect(config.ADMIN_TOKEN).toBeUndefined();
    expect(config.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("names every bad value in one message", () => {
    expect(() => loadConfig({ PORT: "eighty", ANTHROPIC_MODEL: "gpt-9" })).toThrow(
      /PORT[\s\S]*ANTHROPIC_MODEL/,
    );
  });
});

describe("costUsd", () => {
  it("prices input and output tokens per million", () => {
    expect(
      costUsd(MODEL_PRICES["claude-opus-5-5"], { inputTokens: 1_000_000, outputTokens: 1_000_000 }),
    ).toBe(24);
  });

  it("is zero without a price", () => {
    expect(costUsd(null, { inputTokens: 500, outputTokens: 500 })).toBe(0);
  });
});

describe("RateLimiter", () => {
  it("blocks a key after its allowance and frees it when the window ends", () => {
    let now = 0;
    const limiter = new RateLimiter(2, 1000, () => now);
    expect([limiter.allow("ip"), limiter.allow("ip"), limiter.allow("ip")]).toEqual([true, true, false]);
    now = 1000;
    expect(limiter.allow("ip")).toBe(true);
  });

  it("keeps keys apart", () => {
    const limiter = new RateLimiter(1, 1000, () => 0);
    expect(limiter.allow("a")).toBe(true);
    expect(limiter.allow("b")).toBe(true);
  });
});

describe("SpendTracker", () => {
  it("is exhausted once the day's total reaches the cap", () => {
    const spend = new SpendTracker(0.5, () => Date.UTC(2026, 11, 1));
    spend.record(0.3);
    expect(spend.exhausted).toBe(false);
    spend.record(0.2);
    expect(spend.exhausted).toBe(true);
  });

  it("starts again on the next UTC day", () => {
    let now = Date.UTC(2026, 11, 1, 23, 0);
    const spend = new SpendTracker(0.5, () => now);
    spend.record(1);
    now = Date.UTC(2026, 11, 2, 0, 1);
    expect(spend.exhausted).toBe(false);
  });
});

describe("SessionMemory", () => {
  it("keeps only the most recent turns", () => {
    const memory = new SessionMemory(2, 60_000);
    for (const q of ["one", "two", "three"]) memory.append("s", { question: q, answer: "a" });
    expect(memory.get("s").map((t) => t.question)).toEqual(["two", "three"]);
  });

  it("forgets a session after its time to live", () => {
    let now = 0;
    const memory = new SessionMemory(3, 1000, 10, () => now);
    memory.append("s", { question: "q", answer: "a" });
    now = 1001;
    expect(memory.get("s")).toEqual([]);
  });
});

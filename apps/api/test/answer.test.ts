import { describe, expect, it } from "vitest";
import { answerQuestion } from "../src/answer.ts";
import { Corpus, loadSnapshot } from "../src/corpus.ts";
import { SpendTracker } from "../src/limits.ts";
import { SessionMemory } from "../src/memory.ts";
import { OfflineProvider } from "../src/providers/offline.ts";
import { fixtureKnowledge, ScriptedProvider, silentLogger } from "./helpers.ts";

async function setup(provider: ScriptedProvider, cap = 10) {
  const options = { knowledgeDir: fixtureKnowledge, minLexicalScore: 0.5, minSimilarity: 0.5 };
  const corpus = new Corpus(await loadSnapshot(options), () => loadSnapshot(options));
  const deps = {
    corpus,
    provider,
    memory: new SessionMemory(3, 60_000),
    spend: new SpendTracker(cap),
    topK: 4,
    logger: silentLogger,
  };
  const signal = new AbortController().signal;
  return { deps, signal };
}

const answerWith = (text: string) => () => ({
  text,
  stopReason: "end_turn" as const,
  usage: { inputTokens: 1000, outputTokens: 100 },
});

describe("answerQuestion", () => {
  it("refuses without calling the model when no passage clears the threshold", async () => {
    const provider = new ScriptedProvider(answerWith("should never be used [1]"));
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "Do you sell helicopters?" }, signal);
    expect(provider.answerRequests).toHaveLength(0);
    expect(result).toMatchObject({ refused: true, handoff: true, citations: [] });
  });

  it("refuses and hides the answer when it cites a passage that was not supplied", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five days. [7]"));
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "How long do refunds take?" }, signal);
    expect(result.refused).toBe(true);
    expect(result.handoff).toBe(true);
    expect(result.answer).not.toContain("five days");
  });

  it("refuses when the answer carries no citation at all", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five days."));
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "How long do refunds take?" }, signal);
    expect(result.refused).toBe(true);
  });

  it("treats the NOT_ANSWERABLE reply as a refusal", async () => {
    const provider = new ScriptedProvider(answerWith("NOT_ANSWERABLE"));
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "How long do refunds take?" }, signal);
    expect(result.refused).toBe(true);
    expect(result.answer).toContain("talk to a person");
  });

  it("returns citations for the markers used, renumbered in order of first use", async () => {
    const provider = new ScriptedProvider(
      answerWith("Shipping is free above 50 pounds. [2] Refunds take five working days. [1]"),
    );
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "refunds and shipping costs" }, signal);
    expect(result.refused).toBe(false);
    expect(result.answer).toBe("Shipping is free above 50 pounds. [1] Refunds take five working days. [2]");
    expect(result.citations.map((c) => c.id)).toEqual(
      expect.arrayContaining(["shipping#costs"]),
    );
    expect(result.citations).toHaveLength(2);
    expect(result.citations[0]?.url).toMatch(/^\/docs\//);
  });

  it("rewrites a follow-up with the previous turn before searching", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five working days. [1]"));
    const { deps, signal } = await setup(provider);
    await answerQuestion(deps, { question: "How long do refunds take?", sessionId: "abc" }, signal);
    await answerQuestion(deps, { question: "and for exchanges?", sessionId: "abc" }, signal);
    expect(provider.rewriteCalls).toHaveLength(1);
    expect(provider.rewriteCalls[0]?.history).toHaveLength(1);
  });

  it("skips the rewrite call for the first question of a session", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five working days. [1]"));
    const { deps, signal } = await setup(provider);
    await answerQuestion(deps, { question: "How long do refunds take?", sessionId: "new" }, signal);
    expect(provider.rewriteCalls).toHaveLength(0);
  });

  it("prices the call from the model table and records it against today's spend", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five working days. [1]"));
    const { deps, signal } = await setup(provider);
    const result = await answerQuestion(deps, { question: "How long do refunds take?" }, signal);
    // Haiku 5.5: 1000 input tokens at $0.10 per million plus 100 output tokens at $0.50 per million.
    expect(result.usage.costUsd).toBeCloseTo(0.00015, 9);
    expect(deps.spend.spentToday).toBeCloseTo(0.00015, 9);
  });

  it("refuses to start a call once the daily cap is used up", async () => {
    const provider = new ScriptedProvider(answerWith("Refunds take five working days. [1]"));
    const { deps, signal } = await setup(provider, 0);
    await expect(answerQuestion(deps, { question: "How long do refunds take?" }, signal)).rejects.toMatchObject({
      code: "daily_spend_cap",
    });
    expect(provider.answerRequests).toHaveLength(0);
  });
});

describe("OfflineProvider", () => {
  it("builds an answer from the best sentences, each with its passage number", async () => {
    const { deps, signal } = await setup(new ScriptedProvider(answerWith("unused [1]")));
    const retrieval = await deps.corpus.current().retriever.search("refund window");
    const streamed: string[] = [];
    const answer = await new OfflineProvider().answer({
      question: "refund window",
      passages: retrieval.passages,
      history: [],
      signal,
      onToken: (t) => streamed.push(t),
    });
    expect(answer.text).toMatch(/\[1\]/);
    expect(streamed.join("")).toBe(answer.text);
    expect(answer.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it("is free, so the offline stand-in never spends the daily cap", () => {
    expect(new OfflineProvider().price).toBeNull();
  });
});

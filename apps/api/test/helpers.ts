import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { createApp } from "../src/app.ts";
import { loadConfig, type Config } from "../src/config.ts";
import { Corpus, loadSnapshot } from "../src/corpus.ts";
import { HandoffStore } from "../src/handoff.ts";
import { RateLimiter, SpendTracker } from "../src/limits.ts";
import { SessionMemory, type Turn } from "../src/memory.ts";
import { MODEL_PRICES, type TokenUsage } from "../src/prices.ts";
import type { AnswerProvider, AnswerRequest, AnswerResult } from "../src/providers/types.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const fixtureKnowledge = path.join(here, "fixtures", "knowledge");

export type Reply = (request: AnswerRequest) => AnswerResult | Promise<AnswerResult>;

/** A provider whose replies are scripted by the test. It counts calls so tests can assert the model was not used. */
export class ScriptedProvider implements AnswerProvider {
  readonly name = "claude" as const;
  readonly model = "claude-haiku-5-5";
  readonly price = MODEL_PRICES["claude-haiku-5-5"];
  readonly answerRequests: AnswerRequest[] = [];
  readonly rewriteCalls: Array<{ question: string; history: readonly Turn[] }> = [];
  private readonly usage: TokenUsage = { inputTokens: 1000, outputTokens: 100 };

  constructor(private readonly reply: Reply) {}

  async answer(request: AnswerRequest): Promise<AnswerResult> {
    this.answerRequests.push(request);
    const result = await this.reply(request);
    for (const word of result.text.match(/\S+\s*/g) ?? []) request.onToken?.(word);
    return result;
  }

  rewrite(question: string, history: readonly Turn[]) {
    this.rewriteCalls.push({ question, history });
    const last = history.at(-1);
    return Promise.resolve({ query: last ? `${last.question} ${question}` : question, usage: this.usage });
  }
}

export function testConfig(env: Record<string, string> = {}): Config {
  return loadConfig({ KNOWLEDGE_DIR: fixtureKnowledge, TRUST_PROXY: "true", LOG_LEVEL: "silent", ...env });
}

export const silentLogger = pino({ level: "silent" });

export interface TestApp {
  readonly app: ReturnType<typeof createApp>;
  readonly provider: ScriptedProvider;
  readonly config: Config;
  readonly spend: SpendTracker;
  readonly memory: SessionMemory;
  readonly handoffs: HandoffStore;
}

/** A full app over the fixture knowledge folder, with a scripted model. Nothing touches the network. */
export async function createTestApp(reply: Reply, env: Record<string, string> = {}): Promise<TestApp> {
  const config = testConfig(env);
  const options = {
    knowledgeDir: config.KNOWLEDGE_DIR,
    minLexicalScore: config.MIN_LEXICAL_SCORE,
    minSimilarity: config.MIN_SIMILARITY,
  };
  const corpus = new Corpus(await loadSnapshot(options), () => loadSnapshot(options));
  const provider = new ScriptedProvider(reply);
  const dir = await mkdtemp(path.join(os.tmpdir(), "dsw-handoffs-"));
  const spend = new SpendTracker(config.DAILY_SPEND_CAP_USD);
  const memory = new SessionMemory(config.MEMORY_TURNS, 60_000);
  const handoffs = new HandoffStore(path.join(dir, "handoffs.jsonl"));
  const app = createApp({
    config,
    logger: silentLogger,
    corpus,
    provider,
    memory,
    spend,
    limiter: new RateLimiter(config.RATE_LIMIT_PER_MINUTE, 60_000),
    handoffs,
  });
  return { app, provider, config, spend, memory, handoffs };
}

export const jsonRequest = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7", ...headers },
  body: JSON.stringify(body),
});

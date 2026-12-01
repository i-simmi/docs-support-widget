import { serve } from "@hono/node-server";
import Anthropic from "@anthropic-ai/sdk";
import pino from "pino";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { Corpus, loadSnapshot } from "./corpus.ts";
import { createLocalEmbedder } from "./embeddings.ts";
import { HandoffStore } from "./handoff.ts";
import { RateLimiter, SpendTracker } from "./limits.ts";
import { SessionMemory } from "./memory.ts";
import { MODEL_PRICES } from "./prices.ts";
import { ClaudeProvider } from "./providers/claude.ts";
import { OfflineProvider } from "./providers/offline.ts";
import type { AnswerProvider } from "./providers/types.ts";

const SESSION_TTL_MS = 30 * 60 * 1000;
const SHUTDOWN_GRACE_MS = 10_000;

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const logger = pino({ level: config.LOG_LEVEL });

  const embedder = config.EMBEDDINGS === "local" ? await createLocalEmbedder() : undefined;
  const indexOptions = {
    knowledgeDir: config.KNOWLEDGE_DIR,
    embedder,
    minLexicalScore: config.MIN_LEXICAL_SCORE,
    minSimilarity: config.MIN_SIMILARITY,
  };
  const corpus = new Corpus(await loadSnapshot(indexOptions), () => loadSnapshot(indexOptions));

  const provider: AnswerProvider = config.ANTHROPIC_API_KEY
    ? new ClaudeProvider(
        new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, timeout: config.MODEL_TIMEOUT_MS, maxRetries: 2 }),
        config.ANTHROPIC_MODEL,
        MODEL_PRICES[config.ANTHROPIC_MODEL],
        config.MAX_OUTPUT_TOKENS,
      )
    : new OfflineProvider();

  const app = createApp({
    config,
    logger,
    corpus,
    provider,
    memory: new SessionMemory(config.MEMORY_TURNS, SESSION_TTL_MS),
    spend: new SpendTracker(config.DAILY_SPEND_CAP_USD),
    limiter: new RateLimiter(config.RATE_LIMIT_PER_MINUTE, 60_000),
    handoffs: new HandoffStore(config.HANDOFF_FILE),
  });

  const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
    logger.info({ port: info.port, provider: provider.name, model: provider.model }, "api listening");
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "shutting down");
    // Stop accepting connections; give in-flight answers a short grace period before exiting.
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(1);
    }, SHUTDOWN_GRACE_MS).unref();
  };
  process.once("SIGTERM", () => {
    shutdown("SIGTERM");
  });
  process.once("SIGINT", () => {
    shutdown("SIGINT");
  });
}

main().catch((err: unknown) => {
  // Logging is not set up if the config is wrong, so the failure goes to stderr directly.
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});

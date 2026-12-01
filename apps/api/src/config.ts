import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { MODEL_PRICES } from "./prices.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const csv = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_MODEL: z
    .enum(Object.keys(MODEL_PRICES) as [keyof typeof MODEL_PRICES, ...(keyof typeof MODEL_PRICES)[]])
    .default("claude-haiku-5-5"),
  ADMIN_TOKEN: z.string().min(16).optional(),
  CORS_ORIGINS: z.string().default("http://localhost:5173").transform(csv),
  TRUST_PROXY: z.stringbool().default(false),
  KNOWLEDGE_DIR: z.string().default(path.join(repoRoot, "knowledge")),
  HANDOFF_FILE: z.string().default(path.join(repoRoot, "data", "handoffs.jsonl")),
  WEB_DIST: z.string().optional(),
  WIDGET_FILE: z.string().default(path.join(repoRoot, "packages", "widget", "dist", "widget.js")),
  EMBEDDINGS: z.enum(["off", "local"]).default("off"),
  MIN_LEXICAL_SCORE: z.coerce.number().min(0).default(0.5),
  MIN_SIMILARITY: z.coerce.number().min(-1).max(1).default(0.5),
  TOP_K: z.coerce.number().int().min(1).max(8).default(4),
  MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(4096).default(600),
  MEMORY_TURNS: z.coerce.number().int().min(0).max(10).default(3),
  MAX_QUESTION_CHARS: z.coerce.number().int().min(10).max(2000).default(500),
  MAX_BODY_BYTES: z.coerce.number().int().min(256).max(1_000_000).default(8192),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(20),
  DAILY_SPEND_CAP_USD: z.coerce.number().positive().default(1),
  MODEL_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30_000),
});

export type Config = z.infer<typeof schema>;

/**
 * Reads and validates the environment once. A bad value stops the process at startup with
 * one line per problem, instead of failing later on the first request.
 */
export function loadConfig(env: Record<string, string | undefined>): Config {
  // An empty line in .env (ADMIN_TOKEN=) means "not set", so it falls back to the default.
  const set = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = schema.safeParse(set);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid configuration:\n${lines.join("\n")}`);
  }
  return parsed.data;
}

// USD per million tokens. One file so a price change is one diff. Source: the Anthropic
// pricing table as given in the project brief (checked 2026-12-01).
export interface Price {
  readonly inputPerMillion: number;
  readonly outputPerMillion: number;
}

export const MODEL_PRICES = {
  "claude-haiku-5-5": { inputPerMillion: 0.1, outputPerMillion: 0.5 },
  "claude-sonnet-5-5": { inputPerMillion: 2, outputPerMillion: 10 },
  "claude-opus-5-5": { inputPerMillion: 4, outputPerMillion: 20 },
} as const satisfies Record<string, Price>;

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** Cost of one call, rounded to the micro-dollar. The offline provider has no price and costs nothing. */
export function costUsd(price: Price | null, usage: TokenUsage): number {
  if (!price) return 0;
  const dollars =
    (usage.inputTokens * price.inputPerMillion + usage.outputTokens * price.outputPerMillion) / 1_000_000;
  return Math.round(dollars * 1_000_000) / 1_000_000;
}

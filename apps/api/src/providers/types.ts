import type { Passage } from "@docs-support/rag";
import type { Price, TokenUsage } from "../prices.ts";
import type { Turn } from "../memory.ts";

export type StopReason = "end_turn" | "max_tokens" | "refusal" | "other";

export interface AnswerRequest {
  readonly question: string;
  readonly passages: readonly Passage[];
  readonly history: readonly Turn[];
  readonly signal: AbortSignal;
  readonly onToken?: (text: string) => void;
}

export interface AnswerResult {
  readonly text: string;
  readonly stopReason: StopReason;
  readonly usage: TokenUsage;
}

/** Either the Claude model or the offline stand-in. The answer flow only knows this interface. */
export interface AnswerProvider {
  readonly name: "claude" | "offline";
  readonly model: string;
  /** Null when the provider costs nothing to run. */
  readonly price: Price | null;
  answer(request: AnswerRequest): Promise<AnswerResult>;
  /** Turns a follow-up into a standalone search query. */
  rewrite(
    question: string,
    history: readonly Turn[],
    signal: AbortSignal,
  ): Promise<{ query: string; usage: TokenUsage }>;
}

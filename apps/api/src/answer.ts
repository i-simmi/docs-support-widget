import type { Logger } from "pino";
import type { Passage } from "@docs-support/rag";
import type { Corpus } from "./corpus.ts";
import type { SpendTracker } from "./limits.ts";
import type { SessionMemory } from "./memory.ts";
import { checkCitations, chunkTitle } from "./citations.ts";
import { SpendCapError } from "./errors.ts";
import { costUsd, type TokenUsage } from "./prices.ts";
import type { AnswerProvider } from "./providers/types.ts";

export interface Citation {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
}

export interface ChatResult {
  readonly answer: string;
  readonly citations: readonly Citation[];
  readonly refused: boolean;
  readonly handoff: boolean;
  readonly usage: TokenUsage & { readonly costUsd: number };
  readonly provider: "claude" | "offline";
  readonly model: string;
}

export interface AnswerDeps {
  readonly corpus: Corpus;
  readonly provider: AnswerProvider;
  readonly memory: SessionMemory;
  readonly spend: SpendTracker;
  readonly topK: number;
  readonly logger: Logger;
}

export interface AnswerInput {
  readonly question: string;
  readonly sessionId?: string;
  readonly onToken?: (text: string) => void;
}

const NO_PASSAGE_TEXT =
  "I could not find that in our documents, so I would rather not guess. You can talk to a person instead.";
const UNVERIFIED_TEXT =
  "I could not check the sources for that answer, so I have not shown it. You can talk to a person instead.";
const NOT_ANSWERABLE = "NOT_ANSWERABLE";
const SNIPPET_CHARS = 200;

const NO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}

function snippetOf(text: string): string {
  if (text.length <= SNIPPET_CHARS) return text;
  return `${text.slice(0, SNIPPET_CHARS).replace(/\s+\S*$/, "")}...`;
}

function citationFor(passage: Passage): Citation {
  const { chunk } = passage;
  return {
    id: chunk.id,
    title: chunkTitle(chunk),
    url: chunk.url,
    snippet: snippetOf(chunk.text),
  };
}

/**
 * The answer flow: rewrite a follow-up, retrieve, refuse without a model call when nothing
 * clears the threshold, ask the model, then check every citation before the answer is sent.
 */
export async function answerQuestion(
  deps: AnswerDeps,
  input: AnswerInput,
  signal: AbortSignal,
): Promise<ChatResult> {
  if (deps.spend.exhausted) throw new SpendCapError();

  const { provider } = deps;
  const history = input.sessionId ? deps.memory.get(input.sessionId) : [];
  const rewritten = history.length > 0 ? await provider.rewrite(input.question, history, signal) : null;
  let usage = rewritten?.usage ?? NO_USAGE;

  const { retriever } = deps.corpus.current();
  const retrieval = await retriever.search(rewritten?.query ?? input.question, deps.topK);

  if (!retrieval.found) {
    return conclude(deps, input, { text: NO_PASSAGE_TEXT, citations: [], usage });
  }

  const answer = await provider.answer({
    question: input.question,
    passages: retrieval.passages,
    history,
    signal,
    onToken: input.onToken,
  });
  usage = addUsage(usage, answer.usage);

  if (answer.text.trim() === NOT_ANSWERABLE) {
    return conclude(deps, input, { text: NO_PASSAGE_TEXT, citations: [], usage });
  }
  const check =
    answer.stopReason === "end_turn" ? checkCitations(answer.text, retrieval.passages.length) : null;
  if (!check?.ok) {
    deps.logger.warn(
      { reason: check?.reason ?? answer.stopReason, passages: retrieval.passages.length },
      "answer dropped: citations could not be verified",
    );
    return conclude(deps, input, { text: UNVERIFIED_TEXT, citations: [], usage });
  }

  const citations = check.passageNumbers.flatMap((n) => {
    const passage = retrieval.passages[n - 1];
    return passage ? [citationFor(passage)] : [];
  });
  return conclude(deps, input, { text: check.text, citations, usage });
}

interface Outcome {
  readonly text: string;
  readonly citations: readonly Citation[];
  readonly usage: TokenUsage;
}

function conclude(deps: AnswerDeps, input: AnswerInput, outcome: Outcome): ChatResult {
  const refused = outcome.citations.length === 0;
  const result: ChatResult = {
    answer: outcome.text,
    citations: outcome.citations,
    refused,
    handoff: refused,
    usage: { ...outcome.usage, costUsd: costUsd(deps.provider.price, outcome.usage) },
    provider: deps.provider.name,
    model: deps.provider.model,
  };
  if (input.sessionId)
    deps.memory.append(input.sessionId, { question: input.question, answer: outcome.text });
  deps.spend.record(result.usage.costUsd);
  return result;
}

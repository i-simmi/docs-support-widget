import { tokenize } from "@docs-support/rag";
import type { Turn } from "../memory.ts";
import type { AnswerProvider, AnswerRequest, AnswerResult } from "./types.ts";

// The stand-in used when no key is set. It does not understand anything: it picks the
// sentences that share the most words with the question and cites the passage each came from.
// That is enough to run the whole flow, citations included, without a model.
const SENTENCES_PER_PASSAGE = 2;
const MAX_SENTENCES = 4;
const FOLLOW_UP_WORDS = new Set([
  "it",
  "its",
  "that",
  "this",
  "they",
  "them",
  "those",
  "there",
  "also",
  "else",
]);

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function sharedWords(sentence: string, questionTerms: ReadonlySet<string>): number {
  return tokenize(sentence).filter((term) => questionTerms.has(term)).length;
}

export class OfflineProvider implements AnswerProvider {
  readonly name = "offline" as const;
  readonly model = "offline-extractive";
  readonly price = null;

  answer({ question, passages, onToken }: AnswerRequest): Promise<AnswerResult> {
    const terms = new Set(tokenize(question));
    const pieces: string[] = [];
    passages.forEach((passage, index) => {
      const best = splitSentences(passage.chunk.text)
        .map((sentence) => ({ sentence, score: sharedWords(sentence, terms) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, SENTENCES_PER_PASSAGE);
      for (const { sentence } of best) pieces.push(`${sentence} [${index + 1}]`);
    });
    const text = pieces.slice(0, MAX_SENTENCES).join(" ");

    // Emit word by word so the widget's streaming path is exercised without a model.
    for (const word of text.match(/\S+\s*/g) ?? []) onToken?.(word);
    return Promise.resolve({ text, stopReason: "end_turn", usage: { inputTokens: 0, outputTokens: 0 } });
  }

  rewrite(question: string, history: readonly Turn[]) {
    const last = history.at(-1);
    // Raw words, not tokenize(): stop words such as "that" are needed to spot a follow-up.
    const words = question.toLowerCase().split(/[^a-z]+/);
    const isFollowUp = words.length <= 4 || words.some((w) => FOLLOW_UP_WORDS.has(w));
    const query = last && isFollowUp ? `${last.question} ${question}` : question;
    return Promise.resolve({ query, usage: { inputTokens: 0, outputTokens: 0 } });
  }
}

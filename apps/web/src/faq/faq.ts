import { slugify } from "@docs-support/rag/browser";
import { parseBlocks } from "../markdown.ts";

export interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

// The FAQ is the second-level headings of a knowledge file. Each heading is one question, and
// the paragraphs under it are the answer. The id is the same slug the API uses for citations,
// so a citation link lands on the right question.
export function faqItems(body: string): FaqItem[] {
  const items: Array<{ question: string; answer: string[] }> = [];
  for (const block of parseBlocks(body)) {
    if (block.kind === "heading" && block.level === 2) {
      items.push({ question: block.text, answer: [] });
    } else if (block.kind === "paragraph") {
      items.at(-1)?.answer.push(block.text);
    }
  }
  return items.map((item) => ({
    id: slugify(item.question),
    question: item.question,
    answer: item.answer.join("\n\n"),
  }));
}

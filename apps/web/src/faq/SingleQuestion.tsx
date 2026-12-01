import { AiOutlineMinus, AiOutlinePlus } from "react-icons/ai";
import type { FaqItem } from "./faq.ts";

export interface SingleQuestionProps extends FaqItem {
  readonly isOpen: boolean;
  readonly onToggle: () => void;
}

export function SingleQuestion({ id, question, answer, isOpen, onToggle }: SingleQuestionProps) {
  return (
    <article className="questions" id={id}>
      <header>
        <h3 className="title">{question}</h3>
        <button
          className="btn-question"
          type="button"
          aria-expanded={isOpen}
          aria-controls={`${id}-answer`}
          aria-label={isOpen ? `Hide answer: ${question}` : `Show answer: ${question}`}
          onClick={onToggle}
        >
          {isOpen ? <AiOutlineMinus /> : <AiOutlinePlus />}
        </button>
      </header>
      {isOpen && (
        <p id={`${id}-answer`} className="answer">
          {answer || "Answer to be written."}
        </p>
      )}
    </article>
  );
}

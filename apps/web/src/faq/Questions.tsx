import { useState } from "react";
import { SingleQuestion } from "./SingleQuestion.tsx";
import type { FaqItem } from "./faq.ts";

export interface QuestionsProps {
  readonly items: readonly FaqItem[];
}

// One answer open at a time, as in the original accordion.
export function Questions({ items }: QuestionsProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section className="container" aria-labelledby="faq-heading">
      <h1 id="faq-heading">Questions</h1>
      {items.map((item) => (
        <SingleQuestion
          key={item.id}
          {...item}
          isOpen={openId === item.id}
          onToggle={() => {
            setOpenId(openId === item.id ? null : item.id);
          }}
        />
      ))}
    </section>
  );
}

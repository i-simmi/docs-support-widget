import { Questions } from "../faq/Questions.tsx";
import { faqItems } from "../faq/faq.ts";
import { findDocument } from "../knowledge.ts";
import { Layout } from "./Layout.tsx";

const faq = findDocument("react-basics-faq");
const items = faqItems(faq?.text ?? "");

export function FaqPage() {
  return (
    <Layout>
      <p className="intro">Browse the FAQ. The chat help above answers from the same text.</p>
      <Questions items={items} />
    </Layout>
  );
}

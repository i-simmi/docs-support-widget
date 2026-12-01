import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Questions } from "../src/faq/Questions.tsx";
import { faqItems } from "../src/faq/faq.ts";
import { findDocument } from "../src/knowledge.ts";

const faq = findDocument("react-basics-faq");

describe("faqItems", () => {
  it("turns each second-level heading into a question with its answer", () => {
    const items = faqItems(faq?.text ?? "");
    expect(items).toHaveLength(6);
    expect(items[0]).toMatchObject({ id: "what-is-jsx", question: "What is JSX?" });
    expect(items[0]?.answer).toContain("syntax extension of JavaScript");
  });
});

describe("Questions accordion", () => {
  it("shows one answer at a time and hides it again on a second click", () => {
    const items = faqItems(faq?.text ?? "");
    render(<Questions items={items} />);
    const show = screen.getByRole("button", { name: "Show answer: What is JSX?" });
    expect(screen.queryByText(/syntax extension/)).toBeNull();

    fireEvent.click(show);
    expect(screen.getByText(/syntax extension/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Hide answer: What is JSX?" }).getAttribute("aria-expanded"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Hide answer: What is JSX?" }));
    expect(screen.queryByText(/syntax extension/)).toBeNull();
  });
});

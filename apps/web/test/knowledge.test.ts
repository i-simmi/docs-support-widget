import { describe, expect, it } from "vitest";
import { documents } from "../src/knowledge.ts";

describe("bundled knowledge", () => {
  it("includes the sample policy documents and the FAQ, each with a title and a page", () => {
    const ids = documents.map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining(["returns", "shipping", "warranty", "react-basics-faq"]));
    for (const doc of documents) {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.url.startsWith("/")).toBe(true);
    }
  });
});

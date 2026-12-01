import { describe, expect, it } from "vitest";
import { chunkDocument, chunkDocuments } from "../src/chunker.ts";
import { parseDocument } from "../src/document.ts";
import { slugify } from "../src/slug.ts";
import type { SourceDocument } from "../src/types.ts";

const doc = (text: string, id = "shop"): SourceDocument => ({ id, title: "Shop", url: `/docs/${id}`, text });

describe("slugify", () => {
  it("lowercases, strips accents and joins words with hyphens", () => {
    expect(slugify("Café Opening Hours!")).toBe("cafe-opening-hours");
  });

  it("uses the fallback when nothing usable is left", () => {
    expect(slugify("???", "intro")).toBe("intro");
  });
});

describe("parseDocument", () => {
  it("takes title and url from front matter and removes the front matter from the body", () => {
    const parsed = parseDocument(
      "returns-policy.md",
      "---\ntitle: Returns policy\nurl: /returns\n---\n\nHello",
    );
    expect(parsed).toEqual({ id: "returns-policy", title: "Returns policy", url: "/returns", text: "Hello" });
  });

  it("falls back to the first heading, then to the file name", () => {
    expect(parseDocument("shipping.md", "# Shipping times\n\nText").title).toBe("Shipping times");
    expect(parseDocument("opening_hours.txt", "Mon to Fri").title).toBe("opening hours");
    expect(parseDocument("shipping.md", "# Shipping times").url).toBe("/docs/shipping");
  });
});

describe("chunkDocument", () => {
  it("splits by heading and keeps the heading path", () => {
    const chunks = chunkDocument(
      parseDocument("returns-policy.md", "# Returns\n\nTop text\n\n## Refund window\n\nRefund text"),
    );
    const refund = chunks.find((c) => c.id === "returns-policy#refund-window");
    expect(refund?.headingPath).toEqual(["Returns", "Refund window"]);
    expect(refund?.text).toBe("Refund text");
    expect(refund?.url).toBe("/docs/returns-policy#refund-window");
  });

  it("gives text before the first heading the anchor intro", () => {
    const chunks = chunkDocument(doc("Just a preamble.\n\n# Later\n\nBody"));
    expect(chunks.map((c) => c.id)).toEqual(["shop#intro", "shop#later"]);
    expect(chunks[0]?.headingPath).toEqual([]);
  });

  it("does not treat a comment inside a code fence as a heading", () => {
    const fixture = parseDocument(
      "returns-policy.md",
      "# Returns\n\n## Refund window\n\nText\n\n```bash\n# not a heading\n```\n\nAfter code",
    );
    const chunks = chunkDocument(fixture);
    expect(chunks.map((c) => c.id)).toEqual(["returns-policy#refund-window"]);
    expect(chunks[0]?.text).toContain("# not a heading");
  });

  it("skips headings that have no body of their own", () => {
    const chunks = chunkDocument(doc("# Empty\n\n## Child\n\nChild text"));
    expect(chunks.map((c) => c.id)).toEqual(["shop#child"]);
    expect(chunks[0]?.headingPath).toEqual(["Empty", "Child"]);
  });

  it("gives repeated headings unique ids", () => {
    const chunks = chunkDocument(doc("## Notes\n\nFirst\n\n## Notes\n\nSecond"));
    expect(chunks.map((c) => c.id)).toEqual(["shop#notes", "shop#notes-2"]);
  });

  it("splits a long section into passages no longer than maxChars", () => {
    const body = "Bikes are inspected before they leave the shop. ".repeat(60);
    const chunks = chunkDocument(doc(`# Long\n\n${body}`), { maxChars: 300, overlapChars: 40 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.text.length).toBeLessThanOrEqual(300);
    expect(chunks.map((c) => c.id)).toEqual(
      chunks.map((_, i) => (i === 0 ? "shop#long" : `shop#long-${i + 1}`)),
    );
  });

  it("repeats the end of one passage at the start of the next", () => {
    const body = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const [first, second] = chunkDocument(doc(`# Overlap\n\n${body}`), { maxChars: 120, overlapChars: 30 });
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    const lastWords = first!.text.split(" ").slice(-2).join(" ");
    expect(second!.text).toContain(lastWords);
  });

  it("cuts a single unbroken run by length rather than dropping it", () => {
    const chunks = chunkDocument(doc(`# Table\n\n${"x".repeat(2000)}`), { maxChars: 500, overlapChars: 0 });
    expect(chunks.length).toBe(4);
    expect(chunks.every((c) => c.text.length <= 500)).toBe(true);
  });
});

describe("chunkDocuments", () => {
  it("keeps ids unique across documents", () => {
    const chunks = chunkDocuments([doc("# A\n\nx", "one"), doc("# A\n\ny", "two")]);
    expect(new Set(chunks.map((c) => c.id)).size).toBe(chunks.length);
  });
});

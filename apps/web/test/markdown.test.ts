import { describe, expect, it } from "vitest";
import { parseBlocks } from "../src/markdown.ts";

describe("parseBlocks", () => {
  it("gives each heading the same id the citation anchors use", () => {
    const [heading] = parseBlocks("## Refund window");
    expect(heading).toEqual({ kind: "heading", level: 2, text: "Refund window", id: "refund-window" });
  });

  it("does not read a line inside a code fence as a heading", () => {
    const blocks = parseBlocks("```bash\n# not a heading\n```");
    expect(blocks).toEqual([{ kind: "code", text: "# not a heading" }]);
  });

  it("joins wrapped lines into one paragraph and groups bullets into one list", () => {
    const blocks = parseBlocks("First line\nsecond line\n\n- one\n- two");
    expect(blocks).toEqual([
      { kind: "paragraph", text: "First line second line" },
      { kind: "list", items: ["one", "two"] },
    ]);
  });
});

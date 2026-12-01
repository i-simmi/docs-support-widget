import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadDocuments } from "../src/loader.ts";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("loadDocuments", () => {
  it("reads Markdown files from a folder in name order and ignores other files", async () => {
    const docs = await loadDocuments(fixtures);
    expect(docs.map((d) => d.id)).toEqual(["returns-policy"]);
    expect(docs[0]?.title).toBe("Returns policy");
    expect(docs[0]?.url).toBe("/returns");
    expect(docs[0]?.text.startsWith("# Returns")).toBe(true);
  });
});

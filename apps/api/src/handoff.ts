import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const handoffSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  question: z.string().trim().min(1).max(2000),
  transcript: z
    .array(z.strictObject({ role: z.enum(["visitor", "assistant"]), text: z.string().max(2000) }))
    .max(40)
    .default([]),
});

export type Handoff = z.infer<typeof handoffSchema>;
export type StoredHandoff = Handoff & { readonly id: string; readonly createdAt: string };

// JSON lines: one request per line, appended, never rewritten. A crash can lose at most the line being written.
export class HandoffStore {
  constructor(readonly path: string) {}

  async add(handoff: Handoff): Promise<StoredHandoff> {
    const record: StoredHandoff = { id: randomUUID(), createdAt: new Date().toISOString(), ...handoff };
    await mkdir(path.dirname(this.path), { recursive: true });
    await appendFile(this.path, `${JSON.stringify(record)}\n`, "utf8");
    return record;
  }

  /** Newest last, as stored. The file is read whole; a queue this small does not need an index. */
  async list(limit: number): Promise<StoredHandoff[]> {
    let text: string;
    try {
      text = await readFile(this.path, "utf8");
    } catch (err) {
      if (isNotFound(err)) return [];
      throw err;
    }
    const lines = text.split("\n").filter((line) => line.length > 0);
    return lines.slice(-limit).map((line) => JSON.parse(line) as StoredHandoff);
  }
}

function isNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "ENOENT";
}

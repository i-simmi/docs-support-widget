import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { handoffSchema } from "../src/handoff.ts";
import { createTestApp, jsonRequest } from "./helpers.ts";
import type { AnswerResult } from "../src/providers/types.ts";

const TOKEN = "a-token-of-at-least-16-chars";
const noModel = (): AnswerResult => ({
  text: "",
  stopReason: "end_turn",
  usage: { inputTokens: 0, outputTokens: 0 },
});
const validHandoff = {
  name: "Ada",
  email: "ada@example.com",
  question: "Can I return a bike after 40 days?",
  transcript: [{ role: "visitor", text: "Can I return a bike after 40 days?" }],
};

describe("handoff schema", () => {
  it("rejects an email that is not an address", () => {
    expect(handoffSchema.safeParse({ ...validHandoff, email: "not-an-email" }).success).toBe(false);
  });

  it("rejects a transcript role it does not know", () => {
    const bad = { ...validHandoff, transcript: [{ role: "admin", text: "hi" }] };
    expect(handoffSchema.safeParse(bad).success).toBe(false);
  });
});

describe("POST /api/handoff", () => {
  it("stores the request as one JSON line and returns 201 with its id", async () => {
    const { app, handoffs } = await createTestApp(noModel);
    const res = await app.request("/api/handoff", jsonRequest(validHandoff));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const stored = await handoffs.list(10);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id, name: "Ada", email: "ada@example.com" });
  });

  it("rejects an invalid email with 400 and stores nothing", async () => {
    const { app, handoffs } = await createTestApp(noModel);
    const res = await app.request("/api/handoff", jsonRequest({ ...validHandoff, email: "x" }));
    expect(res.status).toBe(400);
    expect(await handoffs.list(10)).toEqual([]);
  });
});

describe("admin routes", () => {
  it("are off when no ADMIN_TOKEN is configured", async () => {
    const { app } = await createTestApp(noModel);
    const res = await app.request("/api/admin/handoffs");
    expect(res.status).toBe(503);
  });

  it("refuse a missing or wrong token with 401", async () => {
    const { app } = await createTestApp(noModel, { ADMIN_TOKEN: TOKEN });
    expect((await app.request("/api/admin/handoffs")).status).toBe(401);
    const wrong = await app.request("/api/admin/handoffs", { headers: { "x-admin-token": "nope" } });
    expect(wrong.status).toBe(401);
  });

  it("list the handoff queue with the right token", async () => {
    const { app } = await createTestApp(noModel, { ADMIN_TOKEN: TOKEN });
    await app.request("/api/handoff", jsonRequest(validHandoff));
    const res = await app.request("/api/admin/handoffs", { headers: { "x-admin-token": TOKEN } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { handoffs: Array<{ question: string }> };
    expect(body.handoffs[0]?.question).toBe(validHandoff.question);
  });

  it("reindex the knowledge folder and report the counts", async () => {
    const { app } = await createTestApp(noModel, { ADMIN_TOKEN: TOKEN });
    const res = await app.request("/api/admin/reindex", {
      method: "POST",
      headers: { "x-admin-token": TOKEN },
    });
    const body = (await res.json()) as { documents: number; chunks: number };
    expect(res.status).toBe(200);
    expect(body.documents).toBe(2);
    expect(body.chunks).toBeGreaterThan(2);
  });

  it("writes the queue file so a restart does not lose handoffs", async () => {
    const { app, handoffs } = await createTestApp(noModel);
    await app.request("/api/handoff", jsonRequest(validHandoff));
    const lines = (await readFile(handoffs.path, "utf8")).trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({ email: "ada@example.com" });
  });
});

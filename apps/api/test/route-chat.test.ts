import { describe, expect, it } from "vitest";
import { createTestApp, jsonRequest } from "./helpers.ts";
import type { AnswerResult } from "../src/providers/types.ts";

const good: () => AnswerResult = () => ({
  text: "Refunds go back within 5 working days. [1]",
  stopReason: "end_turn",
  usage: { inputTokens: 1000, outputTokens: 100 },
});

interface SseEvent {
  readonly event: string;
  readonly data: string;
}

/** Splits a text/event-stream body into events. Frames are separated by a blank line. */
function parseSse(body: string): SseEvent[] {
  return body
    .split("\n\n")
    .filter((frame) => frame.trim().length > 0)
    .map((frame) => {
      const lines = frame.split("\n");
      const event = lines.find((l) => l.startsWith("event: "))?.slice(7) ?? "message";
      const data = lines
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("\n");
      return { event, data };
    });
}

describe("POST /api/chat (JSON)", () => {
  it("returns every field of the fixed response contract with the right types", async () => {
    const { app } = await createTestApp(good);
    const res = await app.request("/api/chat", jsonRequest({ question: "How long do refunds take?" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      ["answer", "citations", "handoff", "model", "provider", "refused", "usage"].sort(),
    );
    expect(typeof body["answer"]).toBe("string");
    expect(body["refused"]).toBe(false);
    expect(body["handoff"]).toBe(false);
    expect(body["provider"]).toBe("claude");
    expect(body["model"]).toBe("claude-haiku-5-5");
    expect(body["usage"]).toEqual({
      inputTokens: 1000,
      outputTokens: 100,
      costUsd: expect.any(Number) as unknown,
    });
    const [citation] = body["citations"] as Array<Record<string, unknown>>;
    expect(Object.keys(citation ?? {}).sort()).toEqual(["id", "snippet", "title", "url"]);
    expect(citation?.["id"]).toBe("returns#refund-window");
  });

  it("answers with refused and handoff true, without a model call, when nothing matches", async () => {
    const { app, provider } = await createTestApp(good);
    const res = await app.request("/api/chat", jsonRequest({ question: "Do you sell helicopters?" }));
    const body = (await res.json()) as { refused: boolean; handoff: boolean; citations: unknown[] };
    expect(body).toMatchObject({ refused: true, handoff: true, citations: [] });
    expect(provider.answerRequests).toHaveLength(0);
  });

  it.each([
    ["an empty question", { question: "   " }],
    ["a question over the cap", { question: "x".repeat(501) }],
    ["an unknown field", { question: "refunds", admin: true }],
    ["a session id with spaces", { question: "refunds", sessionId: "a b" }],
  ])("rejects %s with 400", async (_label, body) => {
    const { app } = await createTestApp(good);
    const res = await app.request("/api/chat", jsonRequest(body));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_request");
  });

  it("rejects a body that is not JSON with 400", async () => {
    const { app } = await createTestApp(good);
    const res = await app.request("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
      body: "{not json",
    });
    expect(res.status).toBe(400);
  });

  it("rejects a body over the byte limit with 413", async () => {
    const { app } = await createTestApp(good, { MAX_BODY_BYTES: "1024" });
    const res = await app.request("/api/chat", jsonRequest({ question: "x".repeat(4000) }));
    expect(res.status).toBe(413);
  });

  it("limits each client to the per-minute allowance", async () => {
    const { app } = await createTestApp(good, { RATE_LIMIT_PER_MINUTE: "2" });
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const res = await app.request("/api/chat", jsonRequest({ question: "How long do refunds take?" }));
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("answers 429 once the daily spend cap is reached, without calling the model", async () => {
    const { app, spend, provider } = await createTestApp(good, { DAILY_SPEND_CAP_USD: "0.01" });
    spend.record(0.02);
    const res = await app.request("/api/chat", jsonRequest({ question: "How long do refunds take?" }));
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("daily_spend_cap");
    expect(provider.answerRequests).toHaveLength(0);
  });

  it("hides internal error details from the client", async () => {
    const { app } = await createTestApp(() => {
      throw new Error("connection to db-07 failed at /srv/secret/path");
    });
    const res = await app.request("/api/chat", jsonRequest({ question: "How long do refunds take?" }));
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain("db-07");
    expect(text).not.toContain("/srv/secret");
  });

  it("allows cross-origin reads only from the configured origins", async () => {
    const { app } = await createTestApp(good, { CORS_ORIGINS: "https://shop.example" });
    const allowed = await app.request("/api/health", { headers: { origin: "https://shop.example" } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://shop.example");
    const other = await app.request("/api/health", { headers: { origin: "https://evil.example" } });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("sends security headers", async () => {
    const { app } = await createTestApp(good);
    const res = await app.request("/api/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});

describe("POST /api/chat (stream: true)", () => {
  it("sends token events then one done event carrying the same object as the JSON mode", async () => {
    const { app } = await createTestApp(good);
    const res = await app.request(
      "/api/chat",
      jsonRequest({ question: "How long do refunds take?", stream: true }),
    );
    expect(res.headers.get("content-type")).toMatch(/text\/event-stream/);
    const events = parseSse(await res.text());
    const tokens = events
      .filter((e) => e.event === "token")
      .map((e) => (JSON.parse(e.data) as { text: string }).text);
    const done = events.filter((e) => e.event === "done");
    expect(tokens.length).toBeGreaterThan(0);
    expect(events.at(-1)?.event).toBe("done");
    expect(done).toHaveLength(1);
    const final = JSON.parse(done[0]?.data ?? "{}") as { answer: string; citations: unknown[] };
    expect(final.answer).toContain("[1]");
    expect(final.citations).toHaveLength(1);
  });

  it("answers 429 before the stream opens when the spend cap is reached", async () => {
    const { app, spend } = await createTestApp(good, { DAILY_SPEND_CAP_USD: "0.01" });
    spend.record(1);
    const res = await app.request("/api/chat", jsonRequest({ question: "refunds", stream: true }));
    expect(res.status).toBe(429);
  });
});

describe("unknown routes", () => {
  it("returns a JSON 404", async () => {
    const { app } = await createTestApp(good);
    const res = await app.request("/api/nope");
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("not_found");
  });
});

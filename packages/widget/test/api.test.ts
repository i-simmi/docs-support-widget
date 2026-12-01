import { describe, expect, it, vi } from "vitest";
import { ApiError, createApi } from "../src/api.ts";

function sseResponse(body: string): Response {
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

const answer = {
  answer: "Refunds take five days. [1]",
  citations: [{ id: "returns#refund", title: "Returns", url: "/docs/returns", snippet: "..." }],
  refused: false,
  handoff: false,
};

describe("createApi.ask", () => {
  it("passes each token to the handler and returns the done object", async () => {
    const fetchImpl = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(
        sseResponse(
          `event: token\ndata: {"text":"Refunds "}\n\nevent: token\ndata: {"text":"take five days. [1]"}\n\n` +
            `event: done\ndata: ${JSON.stringify(answer)}\n\n`,
        ),
      ),
    );
    const api = createApi("https://shop.example", fetchImpl);
    const tokens: string[] = [];
    const result = await api.ask("refunds?", "s1", { onToken: (t) => tokens.push(t) });

    expect(tokens.join("")).toBe("Refunds take five days. [1]");
    expect(result).toEqual(answer);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://shop.example/api/chat");
    expect(JSON.parse(typeof init?.body === "string" ? init.body : "")).toEqual({
      question: "refunds?",
      sessionId: "s1",
      stream: true,
    });
  });

  it("surfaces the server's message when the stream sends an error event", async () => {
    const fetchImpl = () =>
      Promise.resolve(
        sseResponse('event: error\ndata: {"error":{"code":"x","message":"Budget used up."}}\n\n'),
      );
    const api = createApi("", fetchImpl);
    await expect(api.ask("q", "s", { onToken: () => undefined })).rejects.toMatchObject({
      message: "Budget used up.",
    });
  });

  it("turns a 429 JSON body into an ApiError with the server's message", async () => {
    const fetchImpl = () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: "rate_limited", message: "Slow down." } }), {
          status: 429,
        }),
      );
    const api = createApi("", fetchImpl);
    const error = await api.ask("q", "s", { onToken: () => undefined }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, message: "Slow down." });
  });

  it("fails when the stream ends without a done event", async () => {
    const fetchImpl = () => Promise.resolve(sseResponse('event: token\ndata: {"text":"half"}\n\n'));
    const api = createApi("", fetchImpl);
    await expect(api.ask("q", "s", { onToken: () => undefined })).rejects.toThrow(/stopped early/);
  });
});

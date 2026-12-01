import { describe, expect, it } from "vitest";
import { readSse, type SseEvent } from "../src/sse.ts";

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<SseEvent[]> {
  const events: SseEvent[] = [];
  for await (const event of readSse(stream)) events.push(event);
  return events;
}

describe("readSse", () => {
  it("reads named events and joins multi-line data", async () => {
    const events = await collect(
      streamOf('event: token\ndata: {"text":"hi"}\n\nevent: done\ndata: line one\ndata: line two\n\n'),
    );
    expect(events).toEqual([
      { event: "token", data: '{"text":"hi"}' },
      { event: "done", data: "line one\nline two" },
    ]);
  });

  it("waits for a complete frame when a chunk ends in the middle of it", async () => {
    const events = await collect(
      streamOf("event: tok", 'en\ndata: {"text":"a"}', "\n\nevent: done\ndata: {}\n\n"),
    );
    expect(events.map((e) => e.event)).toEqual(["token", "done"]);
    expect(events[0]?.data).toBe('{"text":"a"}');
  });

  it("defaults to the message event name and ignores frames with no data", async () => {
    const events = await collect(streamOf(": keep-alive\n\ndata: plain\n\n"));
    expect(events).toEqual([{ event: "message", data: "plain" }]);
  });
});

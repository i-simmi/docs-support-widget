import { readSse } from "./sse.ts";
import type { ChatAnswer, HandoffInput, SiteConfig } from "./types.ts";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface ChatHandlers {
  onToken(text: string): void;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ChatApi {
  readonly config: () => Promise<SiteConfig>;
  readonly ask: (
    question: string,
    sessionId: string,
    handlers: ChatHandlers,
    signal?: AbortSignal,
  ) => Promise<ChatAnswer>;
  readonly handoff: (input: HandoffInput) => Promise<void>;
}

const GENERIC_ERROR = "Something went wrong. Please try again.";

async function errorMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: unknown } } | null;
  const message = body?.error?.message;
  return typeof message === "string" ? message : GENERIC_ERROR;
}

/** Talks to the API at `base`. An empty base means the same origin as the page. */
export function createApi(base: string, fetchImpl: FetchLike = (input, init) => fetch(input, init)): ChatApi {
  const url = (path: string): string => `${base.replace(/\/$/, "")}${path}`;

  return {
    async config() {
      const res = await fetchImpl(url("/api/config"));
      if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
      return (await res.json()) as SiteConfig;
    },

    async ask(question, sessionId, handlers, signal) {
      const res = await fetchImpl(url("/api/chat"), {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/event-stream" },
        body: JSON.stringify({ question, sessionId, stream: true }),
        signal,
      });
      if (!res.ok || !res.body) throw new ApiError(await errorMessage(res), res.status);

      for await (const event of readSse(res.body)) {
        if (event.event === "token") {
          handlers.onToken((JSON.parse(event.data) as { text: string }).text);
        } else if (event.event === "done") {
          return JSON.parse(event.data) as ChatAnswer;
        } else if (event.event === "error") {
          const body = JSON.parse(event.data) as { error?: { message?: string } };
          throw new ApiError(body.error?.message ?? GENERIC_ERROR, 500);
        }
      }
      throw new ApiError("The answer stopped early. Please try again.", 502);
    },

    async handoff(input) {
      const res = await fetchImpl(url("/api/handoff"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
    },
  };
}

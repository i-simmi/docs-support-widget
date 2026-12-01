import { Hono, type Context } from "hono";
import { clientKey } from "../client-key.ts";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { answerQuestion, type AnswerInput } from "../answer.ts";
import { AppError, RateLimitedError, SpendCapError, ValidationError } from "../errors.ts";
import type { AppDeps, AppEnv } from "../app.ts";

export function chatSchema(maxQuestionChars: number) {
  return z.strictObject({
    question: z
      .string({ error: "question must be a string" })
      .trim()
      .min(1, { error: "question is required" })
      .max(maxQuestionChars, { error: `question must be at most ${maxQuestionChars} characters` }),
    sessionId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/, { error: "sessionId may use letters, digits, '-' and '_' (max 64)" })
      .optional(),
    stream: z.boolean().default(false),
  });
}

async function readJson(c: Context): Promise<unknown> {
  return c.req.json().catch(() => {
    throw new ValidationError("The request body must be JSON.");
  });
}

export function chatRoutes(deps: AppDeps): Hono<AppEnv> {
  const { config } = deps;
  const route = new Hono<AppEnv>();
  const schema = chatSchema(config.MAX_QUESTION_CHARS);

  const answerDeps = {
    corpus: deps.corpus,
    provider: deps.provider,
    memory: deps.memory,
    spend: deps.spend,
    topK: config.TOP_K,
    logger: deps.logger,
  };

  route.post("/chat", async (c) => {
    if (!deps.limiter.allow(clientKey(c, config.TRUST_PROXY))) throw new RateLimitedError();
    const parsed = schema.safeParse(await readJson(c));
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request.");
    const input = parsed.data;
    const request: AnswerInput = { question: input.question, sessionId: input.sessionId };

    if (!input.stream) {
      return c.json(await answerQuestion(answerDeps, request, c.req.raw.signal));
    }

    // Checked before the stream opens, so a visitor over budget gets a real 429 and not an error event.
    if (deps.spend.exhausted) throw new SpendCapError();
    return streamSSE(
      c,
      async (stream) => {
        // Token writes are chained so they reach the client in order, and "done" waits for them.
        let pending = Promise.resolve();
        const result = await answerQuestion(
          answerDeps,
          {
            ...request,
            onToken: (text) => {
              pending = pending.then(() =>
                stream.writeSSE({ event: "token", data: JSON.stringify({ text }) }),
              );
            },
          },
          c.req.raw.signal,
        );
        await pending;
        await stream.writeSSE({ event: "done", data: JSON.stringify(result) });
      },
      async (err, stream) => {
        deps.logger.error({ err, requestId: c.var.requestId }, "stream failed");
        const error =
          err instanceof AppError
            ? { code: err.code, message: err.message }
            : { code: "internal", message: "Something went wrong. Please try again." };
        await stream.writeSSE({ event: "error", data: JSON.stringify({ error }) });
      },
    );
  });

  return route;
}

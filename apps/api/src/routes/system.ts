import { Hono } from "hono";
import type { AppDeps, AppEnv } from "../app.ts";

export function systemRoutes(deps: AppDeps): Hono<AppEnv> {
  const route = new Hono<AppEnv>();

  route.get("/health", (c) => {
    const snapshot = deps.corpus.current();
    return c.json({
      status: "ok",
      provider: deps.provider.name,
      model: deps.provider.model,
      documents: snapshot.documentCount,
      chunks: snapshot.chunkCount,
      indexedAt: snapshot.loadedAt.toISOString(),
    });
  });

  route.get("/config", (c) => {
    const { site } = deps.corpus.current();
    return c.json({
      title: site.title,
      greeting: site.greeting,
      suggestedQuestions: site.suggestedQuestions,
      maxQuestionChars: deps.config.MAX_QUESTION_CHARS,
    });
  });

  return route;
}

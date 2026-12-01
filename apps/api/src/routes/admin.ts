import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import type { AppDeps, AppEnv } from "../app.ts";
import { ValidationError } from "../errors.ts";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export function adminRoutes(deps: AppDeps, requireAdmin: MiddlewareHandler<AppEnv>): Hono<AppEnv> {
  const route = new Hono<AppEnv>();
  route.use("*", requireAdmin);

  route.get("/handoffs", async (c) => {
    const parsed = querySchema.safeParse(c.req.query());
    if (!parsed.success) throw new ValidationError("limit must be a whole number from 1 to 500.");
    return c.json({ handoffs: await deps.handoffs.list(parsed.data.limit) });
  });

  route.post("/reindex", async (c) => {
    const snapshot = await deps.corpus.reload();
    deps.logger.info({ documents: snapshot.documentCount, chunks: snapshot.chunkCount }, "reindexed");
    return c.json({
      documents: snapshot.documentCount,
      chunks: snapshot.chunkCount,
      indexedAt: snapshot.loadedAt.toISOString(),
    });
  });

  return route;
}

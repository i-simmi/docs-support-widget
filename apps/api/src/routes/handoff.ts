import { Hono } from "hono";
import { clientKey } from "../client-key.ts";
import { handoffSchema } from "../handoff.ts";
import { RateLimitedError, ValidationError } from "../errors.ts";
import type { AppDeps, AppEnv } from "../app.ts";

export function handoffRoutes(deps: AppDeps): Hono<AppEnv> {
  const route = new Hono<AppEnv>();

  route.post("/handoff", async (c) => {
    if (!deps.limiter.allow(`handoff:${clientKey(c, deps.config.TRUST_PROXY)}`)) throw new RateLimitedError();
    const body: unknown = await c.req.json().catch(() => {
      throw new ValidationError("The request body must be JSON.");
    });
    const parsed = handoffSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request.");
    const stored = await deps.handoffs.add(parsed.data);
    return c.json({ id: stored.id, createdAt: stored.createdAt }, 201);
  });

  return route;
}

import { createHash, timingSafeEqual } from "node:crypto";
import path from "node:path";
import type { Logger } from "pino";
import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { timeout } from "hono/timeout";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "@hono/node-server/serve-static";
import type { Config } from "./config.ts";
import type { Corpus } from "./corpus.ts";
import { AppError, PayloadTooLargeError } from "./errors.ts";
import type { RateLimiter, SpendTracker } from "./limits.ts";
import type { SessionMemory } from "./memory.ts";
import type { HandoffStore } from "./handoff.ts";
import type { AnswerProvider } from "./providers/types.ts";
import { chatRoutes } from "./routes/chat.ts";
import { handoffRoutes } from "./routes/handoff.ts";
import { adminRoutes } from "./routes/admin.ts";
import { systemRoutes } from "./routes/system.ts";

export type AppEnv = { Variables: { requestId: string } };

export interface AppDeps {
  readonly config: Config;
  readonly logger: Logger;
  readonly corpus: Corpus;
  readonly provider: AnswerProvider;
  readonly memory: SessionMemory;
  readonly spend: SpendTracker;
  readonly limiter: RateLimiter;
  readonly handoffs: HandoffStore;
}

// serveStatic resolves its root against the working directory, so absolute config paths are made relative to it.
const relative = (absolute: string): string => path.relative(process.cwd(), path.dirname(absolute));

const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

// Hashing both sides first gives timingSafeEqual two equal-length inputs, so the length of the token is not leaked.
function requireAdmin(expected: string | undefined): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!expected) {
      throw new AppError(503, "admin_disabled", "The admin routes are off. Set ADMIN_TOKEN to turn them on.");
    }
    const given = c.req.header("x-admin-token") ?? "";
    if (!timingSafeEqual(digest(given), digest(expected))) {
      throw new AppError(401, "unauthorized", "The admin token is missing or wrong.");
    }
    await next();
  };
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const { config, logger } = deps;
  const app = new Hono<AppEnv>();

  app.use(requestId());
  app.use(async (c, next) => {
    const started = performance.now();
    await next();
    logger.info(
      {
        requestId: c.var.requestId,
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        ms: Math.round(performance.now() - started),
      },
      "request",
    );
  });
  app.use(secureHeaders());
  app.use(
    "/api/*",
    cors({
      origin: config.CORS_ORIGINS,
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "X-Admin-Token"],
    }),
  );
  app.use("/api/*", timeout(config.MODEL_TIMEOUT_MS + 10_000));
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: config.MAX_BODY_BYTES,
      // Throwing (rather than returning a response) sends the error through the one handler below.
      onError: () => {
        throw new PayloadTooLargeError(config.MAX_BODY_BYTES);
      },
    }),
  );

  app.route("/api", systemRoutes(deps));
  app.route("/api", chatRoutes(deps));
  app.route("/api", handoffRoutes(deps));
  app.route("/api/admin", adminRoutes(deps, requireAdmin(config.ADMIN_TOKEN)));
  // The widget script and, when built, the demo site are served from the same process,
  // so one container and one port are enough for the demo.
  app.get(
    "/widget.js",
    serveStatic({ root: relative(config.WIDGET_FILE), path: path.basename(config.WIDGET_FILE) }),
  );
  if (config.WEB_DIST) {
    const webRoot = path.relative(process.cwd(), config.WEB_DIST);
    // serveStatic is typed for a plain path, so its handlers do not accept a wildcard route's context
    // without a complaint from the type checker. The calls are correct; the directive is limited to them.
    /* eslint-disable @typescript-eslint/no-unsafe-argument */
    const files = serveStatic<AppEnv>({ root: webRoot });
    const index = serveStatic<AppEnv>({ root: webRoot, path: "index.html" });
    app.use("*", (c, next) => (c.req.path.startsWith("/api/") ? next() : files(c, next)));
    app.use("*", (c, next) =>
      c.req.path.startsWith("/api/") || c.req.method !== "GET" ? next() : index(c, next),
    );
    /* eslint-enable @typescript-eslint/no-unsafe-argument */
  }

  app.notFound((c) => c.json({ error: { code: "not_found", message: "No such route." } }, 404));
  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json({ error: { code: err.code, message: err.message } }, err.status);
    }
    if (err instanceof HTTPException) {
      return c.json({ error: { code: "http_error", message: err.message } }, err.status);
    }
    logger.error({ err, requestId: c.var.requestId }, "unhandled error");
    return c.json({ error: { code: "internal", message: "Something went wrong. Please try again." } }, 500);
  });

  return app;
}

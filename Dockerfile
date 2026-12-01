# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@12.23.0 --activate
WORKDIR /repo

# Dependency layer: only manifests, so source edits do not reinstall packages.
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/rag/package.json packages/rag/
COPY packages/widget/package.json packages/widget/
RUN pnpm install --frozen-lockfile --prod

FROM base AS build
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY apps/ apps/
COPY packages/ packages/
COPY knowledge/ knowledge/
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @docs-support/widget build \
 && pnpm --filter @docs-support/web build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=8787 \
    HANDOFF_FILE=/data/handoffs.jsonl \
    WEB_DIST=/repo/apps/web/dist
WORKDIR /repo/apps/api
COPY --from=deps --chown=node:node /repo/node_modules /repo/node_modules
COPY --from=deps --chown=node:node /repo/apps/api/node_modules /repo/apps/api/node_modules
COPY --from=build --chown=node:node /repo/apps/api /repo/apps/api
COPY --from=build --chown=node:node /repo/packages/rag /repo/packages/rag
COPY --from=build --chown=node:node /repo/packages/widget/dist /repo/packages/widget/dist
COPY --from=build --chown=node:node /repo/apps/web/dist /repo/apps/web/dist
COPY --from=build --chown=node:node /repo/knowledge /repo/knowledge
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["./node_modules/.bin/tsx", "src/server.ts"]

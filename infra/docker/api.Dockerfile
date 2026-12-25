# syntax=docker/dockerfile:1.7

# ==============================================================================
# INFINOX Trading Academy API & Worker — Production Multi-Stage Dockerfile
# Targets:
#   - api    (HTTP NestJS REST API on port 4000)
#   - worker (Background Worker: FXBO webhook recovery, video TTL & token cleanup)
# ==============================================================================

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat dumb-init \
  && corepack enable
WORKDIR /app

# ------------------------------------------------------------------------------
# Stage 1: Install dependencies & generate Prisma client
# ------------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY apps/api/package.json ./apps/api/package.json
COPY packages ./packages
RUN pnpm --filter @infinox-academy/api... install --frozen-lockfile || npm --prefix apps/api ci

# ------------------------------------------------------------------------------
# Stage 2: Build TypeScript (dist/main.js & dist/worker.js)
# ------------------------------------------------------------------------------
FROM deps AS builder
COPY apps/api ./apps/api
RUN cd apps/api \
  && npx prisma generate --schema=prisma/schema.prisma \
  && npm run build

# Prune devDependencies for minimal runtime footprint
RUN npm --prefix apps/api prune --omit=dev || true

# ------------------------------------------------------------------------------
# Stage 3: Minimal Non-Root Production Runtime Base
# ------------------------------------------------------------------------------
FROM node:22-alpine AS runner
RUN apk add --no-cache openssl dumb-init \
  && addgroup -g 1001 -S infinox \
  && adduser -u 1001 -S infinox -G infinox

WORKDIR /app/apps/api
ENV NODE_ENV=production

COPY --from=builder --chown=infinox:infinox /app/apps/api/package.json ./package.json
COPY --from=builder --chown=infinox:infinox /app/apps/api/node_modules ./node_modules
COPY --from=builder --chown=infinox:infinox /app/apps/api/dist ./dist
COPY --from=builder --chown=infinox:infinox /app/apps/api/prisma ./prisma

# Ensure generated Prisma engine artifacts remain accessible under read-only rootfs
USER infinox

# ------------------------------------------------------------------------------
# Target A: HTTP API Server
# ------------------------------------------------------------------------------
FROM runner AS api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/main.js"]

# ------------------------------------------------------------------------------
# Target B: Background Worker Process
# ------------------------------------------------------------------------------
FROM runner AS worker
HEALTHCHECK --interval=45s --timeout=5s --start-period=20s --retries=3 \
  CMD pgrep -f "dist/worker.js" >/dev/null || exit 1
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/worker.js"]

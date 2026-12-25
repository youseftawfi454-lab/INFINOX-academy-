# syntax=docker/dockerfile:1.7

# ==============================================================================
# INFINOX Trading Academy Web (Next.js App Router Standalone) — Production
# ==============================================================================

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat dumb-init \
  && corepack enable
WORKDIR /app

# ------------------------------------------------------------------------------
# Stage 1: Install dependencies
# ------------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages ./packages
RUN pnpm --filter @infinox-academy/web... install --frozen-lockfile || npm --prefix apps/web ci

# ------------------------------------------------------------------------------
# Stage 2: Build standalone Next.js production bundle
# ------------------------------------------------------------------------------
FROM deps AS builder
ARG NEXT_PUBLIC_API_BASE_URL=https://academy.infinox.com/api/v1
ARG NEXT_PUBLIC_SITE_URL=https://academy.infinox.com
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

COPY apps/web ./apps/web
RUN cd apps/web && npm run build

# ------------------------------------------------------------------------------
# Stage 3: Minimal Non-Root Standalone Runtime
# ------------------------------------------------------------------------------
FROM node:22-alpine AS runner
RUN apk add --no-cache dumb-init \
  && addgroup -g 1001 -S nodejs \
  && adduser -u 1001 -S nextjs -G nodejs

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/ar').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "apps/web/server.js"]

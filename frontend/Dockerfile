# BuildHub frontend (Next.js dashboard) — multi-stage, monorepo-aware.
# Build context = ./frontend (see docker-compose). node_modules/.next are
# .dockerignored, so the context stays tiny and deps are installed inside.

# ---- deps: install with ALL workspace manifests present so npm links @buildhub/* ----
FROM node:20-alpine AS deps
WORKDIR /app
# Root manifest + lockfile first (best layer caching).
COPY package.json package-lock.json ./
# Every workspace package.json BEFORE npm ci (this is the fix for
# "Can't resolve @buildhub/*": npm needs the manifests to create the symlinks).
COPY apps/dashboard/package.json apps/dashboard/package.json
COPY apps/customer-portal/package.json apps/customer-portal/package.json
COPY apps/public-site/package.json apps/public-site/package.json
COPY apps/super-admin/package.json apps/super-admin/package.json
COPY packages/api-client/package.json packages/api-client/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/i18n/package.json packages/i18n/package.json
COPY packages/permissions/package.json packages/permissions/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN npm ci

# ---- builder: bring source, build standalone dashboard ----
FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* is inlined at build time -> pass the browser-facing API URL here.
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8081/api/v1
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
# node_modules (incl. @buildhub/* symlinks -> ../packages/*) from deps.
COPY --from=deps /app/node_modules ./node_modules
# Full source (node_modules/.next excluded via .dockerignore). The @buildhub/*
# symlinks now resolve to the real package sources copied here.
COPY . .
RUN npm run build

# ---- runner: minimal standalone runtime, non-root ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# Next standalone output (server + traced node_modules) with monorepo layout.
COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/.next/static ./apps/dashboard/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/public ./apps/dashboard/public
USER nextjs
EXPOSE 3000
# outputFileTracingRoot=frontend root => server entry lives here:
CMD ["node", "apps/dashboard/server.js"]

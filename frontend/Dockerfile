# BuildHub frontend (Next.js apps) — multi-stage, monorepo-aware.
# Build context = ./frontend (see docker-compose). node_modules/.next are
# .dockerignored, so the context stays tiny and deps are installed inside.
#
# ЯК Dockerfile барои ҳамаи app-ҳои Next: интихоб бо build-arg `APP`
# (пешфарз: dashboard — рафтори пешина бетағйир). Мисол:
#   docker build --build-arg APP=public-site -t buildhub-frontend-public .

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

# ---- builder: bring source, build the selected app (standalone) ----
FROM node:20-alpine AS builder
WORKDIR /app
# Номи каталог дар apps/ ва суффикси номи package (@buildhub/<APP>).
ARG APP=dashboard
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* is inlined at build time -> pass the browser-facing API URL here.
#
# *** ПЕШФАРЗ ҲАТМАН НИСБӢ АСТ ***
# Ин қимат дар лаҳзаи `npm run build` ба bundle ДАРУН ПУХТА мешавад — на дар
# лаҳзаи оғози контейнер. Пешфарзи пештара `http://localhost:8081/api/v1` буд,
# яъне тасвире, ки `docker-compose.prod.yml` месохт (он барои dashboard ҳеҷ
# `build.args` надорад), браузери ҳар корбарро ба МОШИНИ ХУДИ Ӯ мефиристод.
# Ҳеҷ хатогӣ дар build дида намешуд ва оператор бояд «дар хотир медошт», ки
# бояд build-arg диҳад.
#
# Роҳи НИСБӢ ин синфи хаторо аз реша мебарад: ҳамаи чор app дар ҳамон origin-и
# nginx хизмат мешаванд ва `infrastructure/nginx/nginx.conf` `location /api/`
# дорад, пас `/api/v1` ҳамеша дуруст аст — ҳам дар dev (`localhost:8081`), ҳам
# дар staging, ҳам дар истеҳсол. Ғайр аз ин CSP-и мо `connect-src 'self'` аст:
# ҳар origin-и МУТЛАҚ (зерсоҳаи tenant, домени истеҳсол) дархостро мебаст.
#
# `public-site`, `customer-portal` ва `super-admin` аллакай дар
# `docker-compose.yml` маҳз `/api/v1` мегиранд — акнун dashboard истисно нест.
ARG NEXT_PUBLIC_API_BASE_URL=/api/v1
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
# *** `PUBLIC_SITE_ASSET_PREFIX` БАРТАРАФ ШУД (аудити 4.15) ***
# Он ба `assetPrefix`-и public-site мерафт. Next 15/16 `assetPrefix`-и шакли
# РОҲРО қабул намекунад — build бо `TypeError: Missing parameter name at 2`
# меафтад (бо app-и минималии яксаҳифагӣ низ такрор мешавад). Бархӯрди
# `/_next/`-и ду app дар origin-и муштарак ҳоло дар nginx ҳал мешавад:
# `location /_next/` аввал ба dashboard меравад ва ТАНҲО ҳангоми 404 ба
# public-site мегузарад. Ниг. `infrastructure/nginx/nginx.conf` ва
# `frontend/apps/public-site/next.config.js`.
# node_modules (incl. @buildhub/* symlinks -> ../packages/*) from deps.
COPY --from=deps /app/node_modules ./node_modules
# Full source (node_modules/.next excluded via .dockerignore). The @buildhub/*
# symlinks now resolve to the real package sources copied here.
COPY . .
RUN npm run --workspace=@buildhub/${APP} build
# Баъзе app-ҳо (public-site) каталоги public/ надоранд — то COPY-и runner
# нашиканад, каталоги холӣ кафолат дода мешавад.
RUN mkdir -p apps/${APP}/public

# ---- runner: minimal standalone runtime, non-root ----
FROM node:20-alpine AS runner
WORKDIR /app
ARG APP=dashboard
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    APP=${APP}
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# Next standalone output (server + traced node_modules) with monorepo layout.
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/public ./apps/${APP}/public
USER nextjs
EXPOSE 3000
# outputFileTracingRoot=frontend root => server entry lives here.
#
# *** ЧАРО `sh -c "exec node ..."`, НА `node apps/${APP}/server.js` ***
# Шакли SHELL-и `CMD` -ро Docker ба `/bin/sh -c "..."` мепечонад ва он гоҳ
# PID 1 маҳз `sh` мешавад. `sh` сигналро ба фарзанд НАМЕГУЗАРОНАД: ҳангоми
# `docker stop` node SIGTERM-ро умуман намегирифт, Docker 10 сония интизор
# мешуд ва баъд ба ҲАМА SIGKILL мезад. Дар ҳар чор контейнери frontend ҳар
# deploy маҳз ҳамин буд.
#
# Шакли exec-и оддӣ (`CMD ["node", "apps/${APP}/server.js"]`) кор НАМЕКУНАД:
# он ҳеҷ тағйирёбандаро васеъ намекунад ва роҳ айнан бо `${APP}` мемонд.
# Ҳалли ин ҷо ҳарду шартро мебандад: `sh` стартро мекунад ва васеъкуниро
# медиҳад, вале `exec` худи ӯро бо process-и node ИВАЗ мекунад — яъне node
# PID 1 мешавад ва SIGTERM-ро бевосита мегирад.
CMD ["sh", "-c", "exec node apps/$APP/server.js"]

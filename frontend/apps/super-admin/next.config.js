const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // *** ЧАРО `basePath`, НА `assetPrefix` (дарси Phase 4.15) ***
  // Консол ҳамон origin-и dashboard-ро истифода мебарад (nginx:
  // `http://localhost:8081/platform/...`), бинобар ин асетҳои ду app бояд
  // бархӯрд накунанд. `assetPrefix`-и шакли РОҲ дар Next 15 build-ро мешиканад
  // (`TypeError: Missing parameter name at 2`) — маҳз он як бор image-и
  // `frontend-public`-ро сохта нашуда монд. `basePath` бошад ҲАМ саҳифаҳо ва
  // ҲАМ `/_next/...`-ро бо як префикс мебарад: ҳеҷ rewrite дар nginx лозим
  // нест ва ҳеҷ fallback-и 404 байни app-ҳо намемонад.
  //
  // *** `/platform` -и БРАУЗЕР ≠ `/api/v1/platform/` -и BACKEND ***
  // Ҳарду ҳамон калимаро доранд, вале дар nginx ду `location`-и комилан
  // ҷудо мебошанд: `location /api/` пеш меистад ва префикси дигар дорад,
  // бинобар ин бархӯрд НЕСТ.
  basePath: "/platform",

  // Self-contained server bundle for Docker (minimal runtime image).
  output: "standalone",
  // Monorepo root so file tracing includes workspace packages + hoisted deps.
  outputFileTracingRoot: path.join(__dirname, "../../"),

  // Пакетҳои workspace ҳамчун сарчашмаи TS истеъмол мешаванд.
  // `@buildhub/auth`/`@buildhub/permissions` ҚАСДАН НЕСТАНД: ҳарду мафҳуми
  // TENANT доранд (`selectCompany`, `X-Company-ID`, `hasPermission`-и узвияти
  // ширкат), дар ҳоле ки консоли платформа ҳеҷ ширкат надорад ва ҳамаи
  // дастрасии он cross-tenant аст. Як import кофист, ки сарҳади ду модели
  // комилан гуногуни дастрасӣ омехта шавад. Санҷиш —
  // `app/components/__tests__/isolation.test.ts`.
  transpilePackages: [
    "@buildhub/api-client",
    "@buildhub/i18n",
    "@buildhub/types",
    "@buildhub/ui",
  ],
};

module.exports = nextConfig;

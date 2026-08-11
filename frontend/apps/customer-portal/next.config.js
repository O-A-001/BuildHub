const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // *** ЧАРО `basePath`, НА `assetPrefix` (дарси Phase 4.15) ***
  // Портал ҳамон origin-и dashboard-ро истифода мебарад (nginx:
  // `http://localhost:8081/customer/...`), бинобар ин асетҳои ду app бояд
  // бархӯрд накунанд. `assetPrefix`-и шакли РОҲ дар Next 15 build-ро мешиканад
  // (`TypeError: Missing parameter name at 2`) — маҳз он як бор image-и
  // `frontend-public`-ро сохта нашуда монд. `basePath` бошад ҲАМ саҳифаҳо ва
  // ҲАМ `/_next/...`-ро бо як префикс мебарад: ҳеҷ rewrite дар nginx лозим
  // нест ва ҳеҷ fallback-и 404 байни app-ҳо намемонад.
  basePath: "/customer",

  // Self-contained server bundle for Docker (minimal runtime image).
  output: "standalone",
  // Monorepo root so file tracing includes workspace packages + hoisted deps.
  outputFileTracingRoot: path.join(__dirname, "../../"),

  // Пакетҳои workspace ҳамчун сарчашмаи TS истеъмол мешаванд.
  // `@buildhub/auth`/`@buildhub/permissions` ҚАСДАН НЕСТАНД: портал қабати
  // аутентификатсияи ХУДРО дорад (`app/auth.tsx`), зеро провайдери кормандӣ
  // `selectCompany`/`hasPermission`-и корманд дорад, ки барои харидор маъно
  // надоранд. Санҷиш — `app/components/__tests__/isolation.test.ts`.
  transpilePackages: [
    "@buildhub/api-client",
    "@buildhub/i18n",
    "@buildhub/types",
    "@buildhub/ui",
  ],
};

module.exports = nextConfig;

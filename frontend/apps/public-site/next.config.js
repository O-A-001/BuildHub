const path = require("path");

/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // Bundle-и мустақил барои Docker (мисли dashboard) — runner танҳо
  // `.next/standalone`-ро мегирад, на тамоми node_modules-ро.
  output: "standalone",
  // Решаи monorepo, то file tracing пакетҳои workspace-ро дар бар гирад.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // Пакетҳои workspace ҳамчун манбаи TS истеъмол мешаванд.
  transpilePackages: ["@buildhub/i18n"],
  // *** ЧАРО ИН ҶО `assetPrefix` НЕСТ ***
  //
  // Пештар ин ҷо `assetPrefix: process.env.PUBLIC_SITE_ASSET_PREFIX` меистод
  // (қимати амалӣ `/public-site-assets`), то дар режими path (`/c/<slug>/...`
  // дар origin-и dashboard) асетҳои ду app бархӯрд накунанд.
  //
  // Next 15 ва 16 `assetPrefix`-и шакли РОҲРО қабул НАМЕКУНАНД: build бо
  // `TypeError: Missing parameter name at 2` меафтад. Ин ба коди мо тааллуқ
  // надорад — бо app-и МИНИМАЛИИ яксаҳифагӣ ва дар 15.5.0, 15.5.21, 15.5.22 ва
  // 16.2.12 такрор мешавад; `//host/path` ва қимати холӣ мегузаранд.
  // Оқибат: аз рӯзи гузариши амниятӣ ба Next 15.5.21 (`391d809`) image-и
  // `frontend-public` дар build-и БЕКЭШ умуман сохта намешуд.
  //
  // Ҳалли ҷорӣ дар nginx аст: `/_next/...` аввал ба dashboard меравад ва
  // ТАНҲО ҳангоми 404 ҳамон роҳ аз public-site пурсида мешавад
  // (`infrastructure/nginx/nginx.conf`, `location /_next/` ва
  // `@public_site_assets`). Номи файлҳо аз мазмун hash мешаванд, бинобар ин
  // ду app ҳеҷ гоҳ як роҳро бо мазмуни гуногун надоранд.
};

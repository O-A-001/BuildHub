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
  // Префикси асетҳо ТАНҲО барои режими path (`/c/<slug>/...` дар origin-и
  // dashboard): бе он HTML-и public-site `/_next/...`-ро мепурсид, ки nginx
  // онро ба dashboard мебарад (асетҳои app-и дигар). nginx ҳарду server-ро
  // бо location-и `/public-site-assets/` ба frontend-public бармегардонад.
  // Дар dev-и маҳаллӣ (next dev дар :3000) env холист — рафтор бетағйир.
  assetPrefix: process.env.PUBLIC_SITE_ASSET_PREFIX || undefined,
};

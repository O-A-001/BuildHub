const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Self-contained server bundle for Docker (minimal runtime image).
  output: "standalone",
  // Monorepo root so file tracing includes workspace packages + hoisted deps.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // Transpile workspace packages (consumed as TS source).
  transpilePackages: [
    "@buildhub/types",
    "@buildhub/api-client",
    "@buildhub/i18n",
    "@buildhub/auth",
    "@buildhub/permissions",
    "@buildhub/ui",
  ],
};

module.exports = nextConfig;

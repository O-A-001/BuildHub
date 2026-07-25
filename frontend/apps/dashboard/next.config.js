/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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

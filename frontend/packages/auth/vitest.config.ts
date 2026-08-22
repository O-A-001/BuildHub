// Танзими vitest барои пакети `@buildhub/auth`.
//
// ЧАРО конфигуратсияи ҶУДО лозим аст:
//
// 1. `jsdom` — `AuthProvider` компоненти React аст ва ба `window`, `document`
//    (cookie), `localStorage` ва ҳодисаҳои браузер (`online`) такя мекунад.
// 2. `@buildhub/api-client` ва `@buildhub/types` КОДИ ХОМИ TypeScript-анд
//    (`main` -> `src/…`), бинобар ин alias мустақиман ба сарчашма ишора
//    мекунад — ҳеҷ марҳилаи build пеш аз тест лозим нест.
//
// Ин ҳамон қароре, ки `apps/dashboard/vitest.config.ts` гирифтааст; фарқ танҳо
// дар доираи alias аст, зеро ин пакет ба Next вобаста нест.

import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const here = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@buildhub\/types$/, replacement: here("../types/src/index.ts") },
      { find: /^@buildhub\/api-client$/, replacement: here("../api-client/src/index.ts") },
    ],
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: [here("./vitest.setup.ts")],
    include: ["src/**/__tests__/**/*.test.ts?(x)"],
    exclude: ["**/node_modules/**"],
    clearMocks: true,
  },
});

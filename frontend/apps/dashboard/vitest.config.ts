// Танзими vitest барои санҷиши КОМПОНЕНТҲО-и dashboard.
//
// ЧАРО ин ҷо конфигуратсияи алоҳида лозим аст:
//
// 1. `jsdom` — компонентҳо ба DOM ниёз доранд (React Testing Library).
// 2. Пакетҳои `@buildhub/*` КОДИ ХОМИ TypeScript мебошанд (`main` -> `src/…`),
//    бинобар ин alias-ҳо мустақиман ба файлҳои сарчашма ишора мекунанд —
//    ҳеҷ марҳилаи build пеш аз тест лозим нест.
// 3. `next/navigation` ва `next/link` дар jsdom кор намекунанд (онҳо ба
//    контексти router-и Next ниёз доранд). Ба ҷои `vi.mock` дар ҳар файл, дубли
//    ягона тавассути alias гузошта мешавад — ҳамин тавр ҳар тест ҳамон рафтори
//    пешбинишавандаро мебинад ва такрори код нест.

import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Роҳи мутлақ нисбат ба ҳамин файл (Windows/POSIX — фарқ надорад). */
const here = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

const HARNESS = "./app/components/__tests__/_harness";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // --- пакетҳои workspace (сарчашмаи TS) ---
      { find: /^@buildhub\/types$/, replacement: here("../../packages/types/src/index.ts") },
      { find: /^@buildhub\/api-client$/, replacement: here("../../packages/api-client/src/index.ts") },
      { find: /^@buildhub\/i18n$/, replacement: here("../../packages/i18n/src/index.ts") },
      { find: /^@buildhub\/auth$/, replacement: here("../../packages/auth/src/index.tsx") },
      { find: /^@buildhub\/permissions$/, replacement: here("../../packages/permissions/src/index.tsx") },
      { find: /^@buildhub\/ui$/, replacement: here("../../packages/ui/src/index.tsx") },

      // --- дублҳои Next ---
      { find: /^next\/navigation$/, replacement: here(`${HARNESS}/nextNavigation.ts`) },
      { find: /^next\/link$/, replacement: here(`${HARNESS}/nextLink.tsx`) },

      // --- ҳамон alias-и `@/*`-и `tsconfig.json` ---
      { find: /^@\//, replacement: here("./") },
    ],
  },
  test: {
    environment: "jsdom",
    // Минтақаи вақти ДЕТЕРМИНИСТӢ, ҳамон қимате, ки playwright.config.ts
    // (`timezoneId`) истифода мебарад. Бе ин тестҳои тақвим ба минтақаи
    // вақти МОШИН вобаста мешаванд: дар мошини корӣ (Душанбе, UTC+5) сабз,
    // дар runner-и CI (UTC) сурх — маҳз ҳамин ҳолат дар CI рух дод
    // (интизор 2026-06-28T19:00Z, гирифт 2026-06-29T00:00Z). Маҳсулот дуруст
    // кор мекунад (company TZ -> fallback ба браузер); ноустувор худи тест буд.
    env: { TZ: "Asia/Dushanbe" },
    // `globals: false` — `tsconfig.json` ба ман тааллуқ надорад ва `types`
    // надорад, бинобар ин ҳар тест `describe/it/expect`-ро ошкоро ворид мекунад.
    globals: false,
    setupFiles: [here("./vitest.setup.ts")],
    include: ["app/**/__tests__/**/*.test.ts?(x)"],
    // Файлҳои `_harness/*` тестҳо нестанд — онҳо танҳо ёварианд.
    exclude: ["**/node_modules/**", "**/.next/**"],
    clearMocks: true,
  },
});

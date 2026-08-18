// Танзими vitest барои санҷиши КОМПОНЕНТҲО-и портали муштарӣ.
//
// Ҳамон нақшаи `apps/dashboard/vitest.config.ts`:
//
// 1. `jsdom` — компонентҳо ба DOM ниёз доранд (React Testing Library).
// 2. Пакетҳои `@buildhub/*` КОДИ ХОМИ TypeScript мебошанд (`main` -> `src/…`),
//    бинобар ин alias-ҳо мустақиман ба файлҳои сарчашма ишора мекунанд —
//    ҳеҷ марҳилаи build пеш аз тест лозим нест.
// 3. `next/navigation` ва `next/link` дар jsdom кор намекунанд (онҳо ба
//    контексти router-и Next ниёз доранд). Ба ҷои `vi.mock` дар ҳар файл, дубли
//    ягона тавассути alias гузошта мешавад.
//
// ФАРҚ АЗ DASHBOARD: alias-ҳои `@buildhub/auth` ва `@buildhub/permissions`
// ҚАСДАН нестанд — портал ба он қабатҳо вобаста нест ва набояд шавад
// (`app/components/__tests__/isolation.test.ts` инро месанҷад).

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
    // (`timezoneId`) истифода мебарад — вагарна тестҳои сана дар мошини корӣ
    // (Душанбе, UTC+5) сабз ва дар runner-и CI (UTC) сурх мешаванд.
    env: { TZ: "Asia/Dushanbe" },
    // `globals: false` — ҳар тест `describe/it/expect`-ро ошкоро ворид мекунад.
    globals: false,
    setupFiles: [here("./vitest.setup.ts")],
    include: ["app/**/__tests__/**/*.test.ts?(x)"],
    // Файлҳои `_harness/*` тестҳо нестанд — онҳо танҳо ёварианд.
    exclude: ["**/node_modules/**", "**/.next/**"],
    clearMocks: true,
    // *** ЧАРО ШУМОРАИ WORKER МАҲДУД АСТ ***
    //
    // Пешфарзи vitest аз шумораи ЯДРО ҳисоб мешавад ва дар мошини бисёрядрагӣ
    // муҳити jsdom-ро аз ҳад зиёд мепартояд. Ҳангоми валидатсияи ниҳоӣ ин
    // афтишҳои ТАСОДУФӢ медод — ҳар бор дар файли дигар, дар ҳоле ки ҳамон
    // тестҳо дар танҳоӣ ҳамеша сабз буданд. Сабаб гуруснагии CPU буд:
    // `waitFor` мӯҳлаташ мегузашт, гарчанде компонент дуруст кор мекард.
    //
    // Ҳеҷ тест хомӯш намешавад ва ҳеҷ мӯҳлат дароз намешавад — ин танҳо suite-ро
    // аз шумораи ядрои мошин ҶУДО мекунад (ва одатан ТЕЗТАР низ мешавад).
    maxWorkers: 6,
    minWorkers: 1,
  },
});

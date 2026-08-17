// Танзими vitest барои санҷиши компонентҳо ва lib-и public-site.
//
// Ҳамон услуби apps/dashboard/vitest.config.ts (қарордод §7):
//
// 1. `jsdom` — компонентҳо ба DOM ниёз доранд (React Testing Library).
// 2. Пакетҳои `@buildhub/*` коди хоми TypeScript мебошанд — alias-ҳо
//    мустақиман ба сарчашма ишора мекунанд, марҳилаи build лозим нест.
//    Ин ҷо ТАНҲО `@buildhub/i18n` alias мешавад: public-site дидаю дониста
//    аз auth/permissions/ui/api-client-и dashboard ҷудо аст (тести
//    noDashboardImport инро месанҷад).
// 3. `next/navigation` ва `next/link` дар jsdom кор намекунанд — дубли ягона
//    тавассути alias, на `vi.mock` дар ҳар файл.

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
      // --- пакети workspace (сарчашмаи TS) ---
      { find: /^@buildhub\/i18n$/, replacement: here("../../packages/i18n/src/index.ts") },

      // --- дублҳои Next ---
      { find: /^next\/navigation$/, replacement: here(`${HARNESS}/nextNavigation.ts`) },
      { find: /^next\/link$/, replacement: here(`${HARNESS}/nextLink.tsx`) },
    ],
  },
  test: {
    environment: "jsdom",
    // Минтақаи вақти детерминистӣ — ҳамон қимати dashboard/playwright, то
    // тестҳо дар мошини корӣ ва CI якхела бошанд.
    env: { TZ: "Asia/Dushanbe" },
    // `globals: false` — ҳар тест `describe/it/expect`-ро ошкоро ворид мекунад.
    globals: false,
    setupFiles: [here("./vitest.setup.ts")],
    include: [
      "app/**/__tests__/**/*.test.ts?(x)",
      "lib/**/__tests__/**/*.test.ts?(x)",
    ],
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

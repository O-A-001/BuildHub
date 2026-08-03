// Мутобиқати `MAP` бо луғати `@buildhub/i18n`.
//
// ЧАРО АЗ ФАЙЛ ХОНДА МЕШАВАД, НА ТАВАССУТИ `translate`: namespace-и
// `public.map.*` дар barrel-и `packages/i18n/src/public/index.ts` васл
// мешавад, ва он файли МУШТАРАК аст (сатри васл кори orchestrator). Тест
// набояд ба тартиби васл вобаста бошад — вагарна ё сурхи бардурӯғ медод, ё
// (баъди васл) хомӯш мемонд. Ҳамон намунаи `lib/__tests__/
// apartmentQueryContract.test.ts`, ки сарчашмаи пакети дигарро мустақим
// мехонад.
//
// Ҳамин тавр калиди фаромӯшшуда ё матни дар як забон набуда ҲОЗИР ҳам сурх
// мешавад, на пас аз васл кардани barrel.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MAP } from "../messages";

const HERE = dirname(fileURLToPath(import.meta.url));
// __tests__ -> map -> features -> app -> public-site -> apps -> frontend
const NAMESPACE_FILE = join(
  HERE,
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "packages",
  "i18n",
  "src",
  "public",
  "map.ts",
);

const source = readFileSync(NAMESPACE_FILE, "utf8");
const entries = Object.entries(MAP);

/** Чанд бор калид дар луғат эълон шудааст (интизор: се маротиба — tg/ru/en). */
function declarationCount(key: string): number {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return source.match(new RegExp(`"${escaped}":`, "g"))?.length ?? 0;
}

describe("map i18n keys", () => {
  it("is not empty (a broken import must not make the suite pass)", () => {
    expect(entries.length).toBeGreaterThan(20);
  });

  it("uses only the public.map.* namespace", () => {
    for (const [name, key] of entries) {
      expect(key.startsWith("public.map."), `${name} -> ${key}`).toBe(true);
    }
  });

  it("maps every name to a distinct key", () => {
    const keys = entries.map(([, key]) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("declares every key in tg, ru and en", () => {
    for (const [name, key] of entries) {
      expect(declarationCount(key), `${name} (${key})`).toBe(3);
    }
  });

  it("reads a real namespace file (a wrong path must fail loudly)", () => {
    expect(source).toContain("export const map: PublicNamespace");
  });
});

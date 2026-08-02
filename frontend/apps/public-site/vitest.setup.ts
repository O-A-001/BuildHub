// Танзими муҳити санҷиш, ки пеш аз ҲАР файли тест иҷро мешавад.
//
// * matcher-ҳои `@testing-library/jest-dom` (`toBeInTheDocument`, …);
// * тозакунии DOM баъди ҳар тест — `globals: false` аст, бинобар ин RTL
//   `cleanup`-ро худкор сабт карда наметавонад ва мо инро дастӣ мекунем;
// * тоза кардани cookie-и забони public, то тестҳо ба ҳамдигар таъсир накунанд.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * Web Storage дар муҳити тест (айнан ҳамон ҳалли `apps/dashboard/vitest.setup.ts`).
 *
 * ЧАРО ин лозим аст: Node 22+ `globalThis.localStorage`-и ХУДРО ҳамчун getter-и
 * таҷрибавӣ эълон мекунад, ки бе парчами `--localstorage-file` `undefined`
 * бармегардонад. Азбаски vitest равзанаи jsdom-ро ба ҳамон `globalThis` мерезад,
 * эълони Node болост ва `window.localStorage` «нопадид» мешавад. Дилхоҳҳо ва
 * муқоисаи сайти оммавӣ (Phase 4.11) маҳз дар Storage нигоҳ дошта мешаванд,
 * бинобар ин мо онро ошкоро барқарор мекунем: аввал татбиқи худи jsdom, ва агар
 * набошад — хотираи оддӣ.
 */
function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length(): number {
      return data.size;
    },
    clear(): void {
      data.clear();
    },
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    key(index: number): string | null {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string): void {
      data.delete(key);
    },
    setItem(key: string, value: string): void {
      data.set(key, String(value));
    },
  };
}

function isStorage(candidate: unknown): candidate is Storage {
  return (
    typeof candidate === "object" &&
    candidate !== null &&
    typeof (candidate as Storage).setItem === "function"
  );
}

function ensureStorage(name: "localStorage" | "sessionStorage"): void {
  const target = globalThis as unknown as Record<string, unknown>;
  if (isStorage(target[name])) return;
  // `_localStorage`/`_sessionStorage` — татбиқи ҳақиқии jsdom дар ҳамон равзана.
  const fromJsdom = target[`_${name}`];
  Object.defineProperty(globalThis, name, {
    configurable: true,
    enumerable: true,
    writable: true,
    value: isStorage(fromJsdom) ? fromJsdom : createMemoryStorage(),
  });
}

ensureStorage("localStorage");
ensureStorage("sessionStorage");

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  // jsdom cookie-ро дар байни тестҳо нигоҳ медорад — expiry-и гузашта онро
  // нест мекунад (роҳи ягонаи ҳазфи cookie дар document.cookie).
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
});

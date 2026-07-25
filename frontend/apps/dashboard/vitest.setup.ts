// Танзими муҳити санҷиш, ки пеш аз ҲАР файли тест иҷро мешавад.
//
// * matcher-ҳои `@testing-library/jest-dom` (`toBeDisabled`, `toBeInTheDocument` …);
// * барқарорсозии `localStorage`/`sessionStorage` (ниг. эзоҳи поён);
// * тозакунии DOM ва хотира баъди ҳар тест — `globals: false` аст, бинобар ин
//   RTL `cleanup`-ро ХУДКОР сабт карда наметавонад ва мо инро дастӣ мекунем.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * Web Storage дар муҳити тест.
 *
 * ЧАРО ин лозим аст: Node 22+ `globalThis.localStorage`-и ХУДРО ҳамчун getter-и
 * таҷрибавӣ эълон мекунад, ки бе парчами `--localstorage-file` `undefined`
 * бармегардонад. Азбаски vitest равзанаи jsdom-ро ба ҳамон `globalThis` мерезад,
 * эълони Node болост ва `window.localStorage` «нопадид» мешавад. Забони UI
 * (`bh.locale`) ва интихоби рӯйхат (`bh.units.selection`) маҳз дар Storage
 * нигоҳ дошта мешаванд, бинобар ин мо онро ошкоро барқарор мекунем:
 * аввал татбиқи худи jsdom, ва агар набошад — хотираи оддӣ.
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
  window.sessionStorage.clear();
});

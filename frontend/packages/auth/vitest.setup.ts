// Танзими муҳити санҷиш барои пакети `@buildhub/auth`.
//
// * matcher-ҳои `@testing-library/jest-dom`;
// * барқарорсозии `localStorage` (ниг. поён);
// * тозакунии DOM баъди ҳар тест — `globals: false` аст, бинобар ин RTL
//   `cleanup`-ро ХУДКОР сабт карда наметавонад.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * Web Storage дар муҳити тест.
 *
 * ЧАРО ин лозим аст: Node 22+ `globalThis.localStorage`-и ХУДРО ҳамчун getter-и
 * таҷрибавӣ эълон мекунад, ки бе парчами `--localstorage-file` `undefined`
 * бармегардонад. Азбаски vitest равзанаи jsdom-ро ба ҳамон `globalThis` мерезад,
 * эълони Node болост ва `window.localStorage` «нопадид» мешавад. `AuthProvider`
 * маҳз ба он такя мекунад (`bh.company`, тозакунии калидҳои `bh.`), бинобар ин
 * мо онро ошкоро барқарор мекунем. Ҳамон қароре, ки dashboard гирифтааст —
 * такрор аст, вале алтернатива вобастагии пакет ба АПП мебуд.
 */
function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length(): number {
      return data.size;
    },
    clear: (): void => data.clear(),
    getItem: (key: string): string | null => data.get(key) ?? null,
    key: (index: number): string | null => [...data.keys()][index] ?? null,
    removeItem: (key: string): void => {
      data.delete(key);
    },
    setItem: (key: string, value: string): void => {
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

const target = globalThis as unknown as Record<string, unknown>;
if (!isStorage(target.localStorage)) {
  const fromJsdom = target._localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: isStorage(fromJsdom) ? fromJsdom : createMemoryStorage(),
  });
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

// Танзими муҳити санҷиш, ки пеш аз ҲАР файли тест иҷро мешавад.
//
// * matcher-ҳои `@testing-library/jest-dom` (`toBeDisabled`, `toBeInTheDocument` …);
// * тозакунии DOM баъди ҳар тест — `globals: false` аст, бинобар ин RTL
//   `cleanup`-ро ХУДКОР сабт карда наметавонад ва мо инро дастӣ мекунем;
// * тозакунии `localStorage`/`sessionStorage`, зеро забон (`bh.locale`) ва
//   интихоби рӯйхат (`bh.units.selection`) дар онҳо нигоҳ дошта мешаванд ва
//   набояд аз як тест ба тести дигар «чакида» раванд.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

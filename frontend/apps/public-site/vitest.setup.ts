// Танзими муҳити санҷиш, ки пеш аз ҲАР файли тест иҷро мешавад.
//
// * matcher-ҳои `@testing-library/jest-dom` (`toBeInTheDocument`, …);
// * тозакунии DOM баъди ҳар тест — `globals: false` аст, бинобар ин RTL
//   `cleanup`-ро худкор сабт карда наметавонад ва мо инро дастӣ мекунем;
// * тоза кардани cookie-и забони public, то тестҳо ба ҳамдигар таъсир накунанд.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  // jsdom cookie-ро дар байни тестҳо нигоҳ медорад — expiry-и гузашта онро
  // нест мекунад (роҳи ягонаи ҳазфи cookie дар document.cookie).
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
});

// Ёварони render барои тестҳои компонентӣ.
//
// Ҳамаи компонентҳои dashboard матни худро аз `useLocale()` мегиранд, бинобар
// ин ҳар render бояд дар `<LocaleProvider>` печонида шавад. `LocaleProvider`
// забонро аз `localStorage` МЕХОНАД (баъди hydration), пас забони тестро низ
// ҳамон тавр мегузорем — ҳамон роҳе, ки корбари ҳақиқӣ истифода мебарад.

import React from "react";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";
import { LocaleProvider } from "../../../locale";

export const LOCALE_STORAGE_KEY = "bh.locale";

export interface RenderWithLocaleOptions extends Omit<RenderOptions, "wrapper"> {
  locale?: Locale;
}

/** Компонентро бо `<LocaleProvider>` ва забони додашуда render мекунад. */
export function renderWithLocale(
  ui: React.ReactElement,
  options: RenderWithLocaleOptions = {}
): RenderResult {
  const { locale = DEFAULT_LOCALE, ...rest } = options;
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  return render(<LocaleProvider>{ui}</LocaleProvider>, rest);
}

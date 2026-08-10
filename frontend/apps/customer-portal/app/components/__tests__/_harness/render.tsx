// Ёварони render барои тестҳои компонентии портал.
//
// Ҳар экрани портал матни худро аз `useLocale()` ва ҳолати сессияро аз
// `useCustomerAuth()` мегирад, бинобар ин ҳар render бояд дар ҲАРДУ провайдер
// печонида шавад — маҳз ҳамон дарахте, ки `app/providers.tsx` дар маҳсулот
// месозад. Забон аз `localStorage` хонда мешавад (баъди hydration), пас
// тест низ ҳамон роҳро истифода мебарад.

import React from "react";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";
import type { CustomerPortalMe } from "@buildhub/types";
import { CustomerAuthProvider } from "../../../auth";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "../../../locale";

export { LOCALE_STORAGE_KEY };

export interface RenderPortalOptions extends Omit<RenderOptions, "wrapper"> {
  locale?: Locale;
}

/** Компонентро бо провайдерҳои воқеӣ ва забони додашуда render мекунад. */
export function renderPortal(
  ui: React.ReactElement,
  options: RenderPortalOptions = {}
): RenderResult {
  const { locale = DEFAULT_LOCALE, ...rest } = options;
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  return render(
    <LocaleProvider>
      <CustomerAuthProvider>{ui}</CustomerAuthProvider>
    </LocaleProvider>,
    rest
  );
}

/** Профили намунавии `GET /portal/me/` — танҳо майдонҳои қарордод. */
export function fakeMe(overrides: Partial<CustomerPortalMe> = {}): CustomerPortalMe {
  return {
    customer: {
      id: "11111111-1111-1111-1111-111111111111",
      full_name: "Азиз Раҳимов",
      phone: "+992900000000",
      email: null,
      language: "tg",
      status: "active",
    },
    company: {
      id: "22222222-2222-2222-2222-222222222222",
      name: "BuildHub Demo",
      logo_url: null,
      support_phone: null,
    },
    summary: {
      units: 1,
      contracts: 1,
      open_requests: 0,
      pending_payments: 2,
      overdue_payments: 0,
      unread_documents: 0,
    },
    ...overrides,
  };
}

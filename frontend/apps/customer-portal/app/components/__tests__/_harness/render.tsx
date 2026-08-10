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
import type {
  CustomerPortalMe,
  CustomerPropertyDetail,
  CustomerPropertyListItem,
} from "@buildhub/types";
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

/**
 * Профили намунавии `GET /portal/me/`.
 *
 * Сохтор АЙНАН ҳамони `PortalMeSerializer` аст (ҳамвор, бе `company`/
 * `summary`) — тарҳи қаблии fixture шакли ХАЁЛӢ дошт ва маҳз ҳамин ҳолат
 * дарси Phase 4.5-ро такрор мекард: ҳарду тараф сабз, браузер сафед.
 */
export function fakeMe(overrides: Partial<CustomerPortalMe> = {}): CustomerPortalMe {
  return {
    customer_number: "CUS-000001",
    display_name: "Азиз Раҳимов",
    preferred_language: "tg",
    portal_status: "active",
    phone_verified: true,
    email_verified: false,
    last_login_at: "2026-08-01T09:00:00Z",
    properties_count: 1,
    notifications: {
      channel_in_app: true,
      channel_email: true,
      channel_sms: false,
      event_types: [],
    },
    ...overrides,
  };
}

/** UUID-и алоқаи намунавӣ — дар тестҳо ҳамчун `propertyId` истифода мешавад. */
export const FAKE_PROPERTY_ID = "aaaaaaaa-1111-2222-3333-444444444444";

/** Сатри рӯйхати «объектҳои ман» — `PortalPropertyListSerializer`. */
export function fakePropertyListItem(
  overrides: Partial<CustomerPropertyListItem> = {}
): CustomerPropertyListItem {
  return {
    id: FAKE_PROPERTY_ID,
    role: "buyer",
    status: "contract_pending",
    share_percent: null,
    project_name: "Сафед Дара",
    building_name: "Блоки А",
    unit_number: "12",
    rooms: 2,
    total_area: "62.50",
    floor_number: 4,
    ...overrides,
  };
}

/**
 * Тафсилоти объект — `PortalPropertyDetailSerializer`.
 *
 * Панҷ бахши охир `null`-анд, маҳз мисли backend-и мавҷи ҷорӣ.
 */
export function fakePropertyDetail(
  overrides: Partial<CustomerPropertyDetail> = {}
): CustomerPropertyDetail {
  return {
    id: FAKE_PROPERTY_ID,
    role: "buyer",
    status: "contract_pending",
    share_percent: "50.00",
    started_at: "2026-03-01T08:00:00Z",
    ended_at: null,
    project: { id: "bbbbbbbb-1111-2222-3333-444444444444", name: "Сафед Дара" },
    building: {
      id: "cccccccc-1111-2222-3333-444444444444",
      name: "Блоки А",
      address: "ш. Душанбе, кӯчаи Рӯдакӣ 100",
    },
    floor: { id: "dddddddd-1111-2222-3333-444444444444", number: 4, name: "Ошёнаи 4" },
    unit: {
      id: "eeeeeeee-1111-2222-3333-444444444444",
      number: "12",
      rooms: 2,
      total_area: "62.50",
      living_area: "40.00",
      floor_number: 4,
      finishing_type: "turnkey",
      status: "sold",
    },
    floor_plan_url: null,
    contract: null,
    installment_plan: null,
    balance: null,
    construction_progress: null,
    handover: null,
    ...overrides,
  };
}

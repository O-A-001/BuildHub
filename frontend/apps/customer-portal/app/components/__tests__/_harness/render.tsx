// Ёварони render барои тестҳои компонентии портал.
//
// Ҳар экрани портал матни худро аз `useLocale()` ва ҳолати сессияро аз
// `useCustomerAuth()` мегирад, бинобар ин ҳар render бояд дар ҲАРДУ провайдер
// печонида шавад — маҳз ҳамон дарахте, ки `app/providers.tsx` дар маҳсулот
// месозад. Забон аз `localStorage` хонда мешавад (баъди hydration), пас
// тест низ ҳамон роҳро истифода мебарад.

import React from "react";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { DEFAULT_LOCALE, formatMoney, type Locale } from "@buildhub/i18n";
import type {
  CustomerBalance,
  CustomerContractDetail,
  CustomerDashboard,
  CustomerContractListItem,
  CustomerDocument,
  CustomerHandoverDetail,
  CustomerHandoverListItem,
  CustomerInstallmentPlan,
  CustomerPayment,
  CustomerPortalMe,
  CustomerProgressPublicationListItem,
  CustomerPropertyDetail,
  CustomerPropertyListItem,
  CustomerReceipt,
  CustomerRequestDetail,
  CustomerRequestListItem,
  CustomerRequestMessage,
  CustomerWarrantyPeriod,
  CustomerWarrantyRequest,
  InstallmentScheduleItem,
  PaymentProof,
  PortalNotification,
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

// =============================================================================
// Fixture-ҳои 9.3–9.5 — шакли ҲАМОН serializer-ҳои backend
// =============================================================================
//
// Ҳар fixture майдонҳои serializer-и ВОҚЕиро дорад (на камтар ва на зиёдтар):
// маҳз ҳамин қоида дарси Phase 4.5-ро бармегардонад — ҳарду тараф сабз,
// браузер сафед. Мувофиқати рӯйхати майдонҳо дар
// `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
// санҷида мешавад, бинобар ин ин ҷо танҳо қиматҳо интихоб мешаванд.

export const FAKE_CONTRACT_ID = "bbbbbbbb-aaaa-2222-3333-444444444444";
export const FAKE_DOCUMENT_ID = "cccccccc-aaaa-2222-3333-444444444444";
export const FAKE_PLAN_ID = "dddddddd-aaaa-2222-3333-444444444444";
export const FAKE_PAYMENT_ID = "eeeeeeee-aaaa-2222-3333-444444444444";
export const FAKE_PROOF_ID = "ffffffff-aaaa-2222-3333-444444444444";
export const FAKE_ITEM_ID = "aaaaaaaa-bbbb-2222-3333-444444444444";

/** `GET /portal/balance/` — `PortalBalanceSerializer`. */
export function fakeBalance(overrides: Partial<CustomerBalance> = {}): CustomerBalance {
  return {
    currency: "TJS",
    contract_value: "250000.00",
    down_payment: "50000.00",
    paid: "70000.00",
    outstanding: "180000.00",
    overdue: "5000.00",
    next_due_date: "2026-09-01",
    next_due_amount: "10000.00",
    ...overrides,
  };
}

/** Сатри рӯйхати шартномаҳо — `PortalContractListSerializer`. */
export function fakeContractListItem(
  overrides: Partial<CustomerContractListItem> = {}
): CustomerContractListItem {
  return {
    id: FAKE_CONTRACT_ID,
    contract_number: "CT-000012",
    external_number: "",
    contract_type: "sale_contract",
    status: "awaiting_signature",
    currency: "TJS",
    contract_value: "250000.00",
    signed_date: null,
    effective_date: null,
    version: 1,
    unit_number: "12",
    project_name: "Сафед Дара",
    ...overrides,
  };
}

/** Тафсилоти шартнома — `PortalContractDetailSerializer`. */
export function fakeContractDetail(
  overrides: Partial<CustomerContractDetail> = {}
): CustomerContractDetail {
  return {
    ...fakeContractListItem(),
    parties: [{ party_role: "buyer", name: "Азиз Раҳимов" }],
    documents_count: 1,
    ...overrides,
  };
}

/** Ҳуҷҷати намоён — `PortalDocumentSerializer`. */
export function fakeDocument(overrides: Partial<CustomerDocument> = {}): CustomerDocument {
  return {
    id: FAKE_DOCUMENT_ID,
    title: "Шартномаи хариду фурӯш",
    document_type: "contract",
    visibility: "customer_visible",
    issued_at: "2026-07-15",
    created_at: "2026-07-15T10:00:00Z",
    content_type: "application/pdf",
    size: 524288,
    ...overrides,
  };
}

/** Сатри ҷадвал — `PortalScheduleItemSerializer`. */
export function fakeScheduleItem(
  overrides: Partial<InstallmentScheduleItem> = {}
): InstallmentScheduleItem {
  return {
    id: FAKE_ITEM_ID,
    sequence: 1,
    due_date: "2026-08-01",
    amount: "10000.00",
    paid_amount: "0.00",
    outstanding_amount: "10000.00",
    status: "upcoming",
    ...overrides,
  };
}

/** Нақшаи қистҳо бо ҷамъбаст ва ҷадвал — `PortalInstallmentPlanSerializer`. */
export function fakeInstallmentPlan(
  overrides: Partial<CustomerInstallmentPlan> = {}
): CustomerInstallmentPlan {
  return {
    id: FAKE_PLAN_ID,
    plan_number: "IP-000007",
    status: "active",
    frequency: "monthly",
    version: 1,
    start_date: "2026-08-01",
    end_date: "2027-07-01",
    unit_number: "12",
    project_name: "Сафед Дара",
    summary: {
      currency: "TJS",
      total_amount: "250000.00",
      down_payment: "50000.00",
      financed_amount: "200000.00",
      scheduled_amount: "200000.00",
      paid_amount: "20000.00",
      outstanding_amount: "180000.00",
      overdue_amount: "5000.00",
      items_count: 2,
      next_due_date: "2026-09-01",
      next_due_amount: "10000.00",
    },
    items: [
      fakeScheduleItem({
        id: FAKE_ITEM_ID,
        sequence: 1,
        due_date: "2026-07-01",
        paid_amount: "5000.00",
        outstanding_amount: "5000.00",
        status: "overdue",
      }),
      fakeScheduleItem({
        id: "aaaaaaaa-cccc-2222-3333-444444444444",
        sequence: 2,
        due_date: "2026-09-01",
        paid_amount: "0.00",
        outstanding_amount: "10000.00",
        status: "upcoming",
      }),
    ],
    ...overrides,
  };
}

/** Пардохт — `PortalPaymentSerializer`. */
export function fakePayment(overrides: Partial<CustomerPayment> = {}): CustomerPayment {
  return {
    id: FAKE_PAYMENT_ID,
    payment_number: "PM-000031",
    payment_date: "2026-07-20",
    amount: "10000.00",
    currency: "TJS",
    method: "bank_transfer",
    status: "confirmed",
    confirmed_at: "2026-07-21T09:30:00Z",
    has_receipt: true,
    ...overrides,
  };
}

/** Расид — `PortalReceiptSerializer` (ҳамаи қиматҳо САТРанд). */
export function fakeReceipt(overrides: Partial<CustomerReceipt> = {}): CustomerReceipt {
  return {
    receipt_number: "RC-000005",
    issued_at: "2026-07-21T09:30:00Z",
    payment_number: "PM-000031",
    payment_date: "2026-07-20",
    amount: "10000.00",
    currency: "TJS",
    method: "bank_transfer",
    customer_number: "CUS-000001",
    property: "Сафед Дара, кв. 12",
    allocations: [
      { plan_number: "IP-000007", sequence: 1, due_date: "2026-07-01", amount: "10000.00" },
    ],
    is_fiscal: false,
    ...overrides,
  };
}

/** Далели пардохт — `PortalPaymentProofSerializer`. */
export function fakePaymentProof(overrides: Partial<PaymentProof> = {}): PaymentProof {
  return {
    id: FAKE_PROOF_ID,
    amount_claimed: "10000.00",
    paid_at_claimed: "2026-07-20",
    status: "submitted",
    review_note: "",
    reviewed_at: null,
    created_at: "2026-07-20T12:00:00Z",
    ...overrides,
  };
}

// =============================================================================
// Fixture-ҳои 9.6/9.7
// =============================================================================

export const FAKE_PUBLICATION_ID = "bbbbbbbb-cccc-2222-3333-444444444444";
export const FAKE_REQUEST_ID = "cccccccc-dddd-2222-3333-444444444444";
export const FAKE_MESSAGE_ID = "dddddddd-eeee-2222-3333-444444444444";
export const FAKE_NOTIFICATION_ID = "eeeeeeee-ffff-2222-3333-444444444444";

/**
 * Нашри пешрафт — `PortalProgressSerializer`.
 *
 * Ҳеҷ калиди ДОХИЛӢ (`variance`, `at_risk`, `wbs`, `contractor`, `cost`) ин
 * ҷо НЕСТ ва набояд илова шавад: тести «маълумоти дохилӣ дар DOM нест» бе
 * fixture-и воқеӣ маънои худро гум мекунад — агар худи fixture чунин калид
 * надошта бошад, тест ҳамеша сабз мешуд. Сарчашмаи ҳақиқат ҳамон рӯйхати
 * `SNAPSHOT_ALLOWED_KEYS`-и backend аст.
 */
export function fakeProgressPublication(
  overrides: Partial<CustomerProgressPublicationListItem> = {}
): CustomerProgressPublicationListItem {
  return {
    id: FAKE_PUBLICATION_ID,
    title: "Августи 2026",
    period_label: "Августи 2026",
    as_of_date: "2026-08-31",
    published_at: "2026-09-02T10:00:00Z",
    project: { id: "bbbbbbbb-1111-2222-3333-444444444444", name: "Сафед Дара" },
    building: {
      id: "cccccccc-1111-2222-3333-444444444444",
      name: "Блоки А",
      address: "ш. Душанбе, кӯчаи Рӯдакӣ 100",
    },
    percent: "42.5",
    building_percent: "51.0",
    stage_label: "Корҳои фасад",
    summary: "Фасади блоки А ба анҷом расид.",
    body: "Дар моҳи август корҳои фасад ва шабакаи барқ иҷро шуданд.",
    locale: "tg",
    forecast_month: "2027-03",
    milestones: [{ name: "Бом пӯшида шуд", actual_date: "2026-08-12" }],
    photos: [
      {
        id: "aaaaaaaa-dddd-2222-3333-444444444444",
        caption: "Фасади блоки А",
        url: "https://cdn.example.com/progress-1.jpg",
      },
    ],
    ...overrides,
  };
}

/** Сатри рӯйхати дархостҳо — `PortalRequestListSerializer`. */
export function fakeRequestListItem(
  overrides: Partial<CustomerRequestListItem> = {}
): CustomerRequestListItem {
  return {
    id: FAKE_REQUEST_ID,
    request_number: "REQ-2026-000012",
    request_type: "payment_question",
    subject: "Саволи ҷадвали пардохт",
    priority: "normal",
    status: "waiting_customer",
    created_at: "2026-08-01T09:00:00Z",
    last_message_at: "2026-08-03T11:00:00Z",
    resolved_at: null,
    unread_count: 1,
    unit_number: "12",
    ...overrides,
  };
}

/** Тафсилоти дархост — `PortalRequestDetailSerializer`. */
export function fakeRequestDetail(
  overrides: Partial<CustomerRequestDetail> = {}
): CustomerRequestDetail {
  return {
    ...fakeRequestListItem(),
    description: "Чаро маблағи қисти август тағйир ёфт?",
    messages_count: 2,
    ...overrides,
  };
}

/** Паём — `PortalRequestMessageSerializer` (БЕ номи муаллиф). */
export function fakeRequestMessage(
  overrides: Partial<CustomerRequestMessage> = {}
): CustomerRequestMessage {
  return {
    id: FAKE_MESSAGE_ID,
    author_kind: "customer",
    body: "Салом, лутфан шарҳ диҳед.",
    created_at: "2026-08-01T09:00:00Z",
    read_at: null,
    attachments: [],
    ...overrides,
  };
}

/** Огоҳинома — `PortalNotificationSerializer` (калид `payload`, на `data`). */
export function fakeNotification(
  overrides: Partial<PortalNotification> = {}
): PortalNotification {
  return {
    id: FAKE_NOTIFICATION_ID,
    type: "portal.request.replied",
    // Сервер сарлавҳаро ба ЯК забон медиҳад — экран аз рӯи `type` тарҷума
    // мекунад.
    title: "Ба дархости шумо ҷавоб омад",
    status: "unread",
    created_at: "2026-08-03T11:00:00Z",
    read_at: null,
    payload: { event: "portal.request.replied", request_id: FAKE_REQUEST_ID },
    ...overrides,
  };
}


// =============================================================================
// Fixture-ҳои 9.8/9.9 — супоридан, кафолат ва сарлавҳа
// =============================================================================
//
// Ҳамон қоида: шакли fixture АЙНАН шакли serializer аст. Махсусан муҳим
// барои dashboard: тести «ҳеҷ калиди дохилӣ дар DOM» бе fixture-и ВОҚЕӢ
// маънои худро гум мекунад — агар худи fixture калиди хатарнок надошта
// бошад, он ҳамеша сабз мешуд. Сарчашма — `PortalDashboardSerializer` ва
// рӯйхати `FORBIDDEN_DASHBOARD_KEYS`-и `services_dashboard.py`.

export const FAKE_HANDOVER_ID = "eeeeeeee-1111-2222-3333-444444444444";
export const FAKE_WARRANTY_ID = "ffffffff-1111-2222-3333-444444444444";
export const FAKE_PERIOD_ID = "aaaaaaaa-eeee-2222-3333-444444444444";

/** Сатри рӯйхати супоридан — `PortalHandoverListSerializer`. */
export function fakeHandoverListItem(
  overrides: Partial<CustomerHandoverListItem> = {}
): CustomerHandoverListItem {
  return {
    id: FAKE_HANDOVER_ID,
    handover_number: "HO-000004",
    status: "ready_for_acceptance",
    readiness: true,
    blockers_count: 0,
    property_id: FAKE_PROPERTY_ID,
    unit_number: "12",
    project_name: "Сафед Дара",
    appointment: {
      id: "bbbbbbbb-eeee-2222-3333-444444444444",
      scheduled_at: "2026-09-10T09:00:00Z",
      location: "Блоки А, ошёнаи 4",
      status: "confirmed",
    },
    accepted_at: null,
    completed_at: null,
    created_at: "2026-08-20T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

/** Тафсилоти супоридан — `PortalHandoverDetailSerializer`. */
export function fakeHandoverDetail(
  overrides: Partial<CustomerHandoverDetail> = {}
): CustomerHandoverDetail {
  return {
    ...fakeHandoverListItem(),
    checklist: [
      {
        id: "cccccccc-eeee-2222-3333-444444444444",
        title: "Тирезаҳо",
        result: "ok",
        reading_value: "",
        sort_order: 1,
      },
      {
        id: "dddddddd-eeee-2222-3333-444444444444",
        title: "Ҳисобаки об",
        result: "issue",
        reading_value: "01234",
        sort_order: 2,
      },
    ],
    defects: [
      {
        id: "eeeeeeee-aaaa-2222-3333-444444444444",
        title: "Кафидаи девор дар ошхона",
        description: "Дарозии тақрибан 30 см.",
        reported_by_kind: "customer",
        status: "open",
        is_open: true,
        created_at: "2026-08-25T10:00:00Z",
        resolved_at: null,
      },
    ],
    documents: [
      {
        id: "ffffffff-aaaa-2222-3333-444444444444",
        title: "Санади қабулу супоридан",
        document_type: "handover_act",
        created_at: "2026-08-26T10:00:00Z",
      },
    ],
    accepted_by_customer: false,
    accepted_by_staff: false,
    ...overrides,
  };
}

/** Даъвои кафолатӣ — `PortalWarrantyRequestSerializer`. */
export function fakeWarrantyRequest(
  overrides: Partial<CustomerWarrantyRequest> = {}
): CustomerWarrantyRequest {
  return {
    id: FAKE_WARRANTY_ID,
    request_number: "WR-2026-000003",
    category: "plumbing",
    description: "Дар ошхона аз зери раковина об мечакад.",
    location_note: "Ошхона",
    status: "under_review",
    reject_reason: "",
    scheduled_at: null,
    resolved_at: null,
    created_at: "2026-09-15T09:00:00Z",
    property_id: FAKE_PROPERTY_ID,
    is_open: true,
    ...overrides,
  };
}

/** Давраи кафолат — `PortalWarrantyPeriodSerializer`. */
export function fakeWarrantyPeriod(
  overrides: Partial<CustomerWarrantyPeriod> = {}
): CustomerWarrantyPeriod {
  return {
    id: FAKE_PERIOD_ID,
    warranty_type: "structure",
    starts_at: "2026-09-01",
    ends_at: "2031-09-01",
    terms: "Кафолати сохтор — 5 сол.",
    is_active: true,
    ...overrides,
  };
}

/** Сарлавҳаи кабинет — `PortalDashboardSerializer` (ҳафт блоки §74). */
export function fakeDashboard(overrides: Partial<CustomerDashboard> = {}): CustomerDashboard {
  return {
    property: {
      primary: {
        id: FAKE_PROPERTY_ID,
        project_name: "Сафед Дара",
        unit_number: "12",
        status: "handover_pending",
        role: "buyer",
      },
      items: [
        {
          id: FAKE_PROPERTY_ID,
          project_name: "Сафед Дара",
          unit_number: "12",
          status: "handover_pending",
          role: "buyer",
        },
      ],
      count: 1,
    },
    finance: {
      currency: "TJS",
      contract_value: "250000.00",
      paid: "70000.00",
      outstanding: "180000.00",
      overdue: "5000.00",
      next_due_date: "2026-09-01",
      next_due_amount: "10000.00",
    },
    progress: {
      overall_percent: "51.0",
      latest_update: {
        id: FAKE_PUBLICATION_ID,
        title: "Августи 2026",
        as_of_date: "2026-08-31",
      },
    },
    documents: {
      recent: [
        {
          id: FAKE_DOCUMENT_ID,
          title: "Шартномаи хариду фурӯш",
          document_type: "contract",
          issued_at: "2026-07-15",
          created_at: "2026-07-15T10:00:00Z",
        },
      ],
      requires_action_count: 1,
    },
    requests: { open_count: 2, unread_count: 1 },
    handover: {
      id: FAKE_HANDOVER_ID,
      status: "ready_for_acceptance",
      readiness: true,
      appointment: {
        id: "bbbbbbbb-eeee-2222-3333-444444444444",
        scheduled_at: "2026-09-10T09:00:00Z",
        location: "Блоки А, ошёнаи 4",
        status: "confirmed",
      },
      blockers_count: 0,
    },
    notifications: { unread_count: 3 },
    ...overrides,
  };
}

/** Ҷавоби саҳифабандишуда бо як сатр — шакли `Paginated<T>`. */
export function page<T>(results: T[]): {
  count: number;
  next: null;
  previous: null;
  results: T[];
} {
  return { count: results.length, next: null, previous: null, results };
}

/**
 * Матни ИНТИЗОРИИ маблағ барои `getByText`.
 *
 * `formatMoney` ҷудокунандаи ҳазорҳоро аз ICU мегирад ва он барои `ru-RU`
 * фосилаи ҒАЙРИШИКАНАНДА (U+00A0) аст. Testing Library бошад матни DOM-ро
 * normalize мекунад ва ҳар фосиларо ба фосилаи ОДДӢ табдил медиҳад —
 * бинобар ин муқоисаи мустақим ҳамеша ноком мешуд. Ҳамин ҷо ҳамон
 * normalize такрор мешавад, то тест ба ICU-и мошин вобаста набошад.
 */
export function moneyText(locale: Locale, value: string, currency: string): string {
  return formatMoney(locale, value, currency).replace(/\s+/g, " ");
}

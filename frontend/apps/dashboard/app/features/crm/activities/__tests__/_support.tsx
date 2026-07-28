// Ёварони муштараки тестҳои фаъолият, тақвим ва намоиш.
//
// ЯГОН компоненти домен mock карда НАМЕШАВАД: сарҳади ягонаи дубл `ApiClient`
// аст (сарҳади шабака) ва `useAuth` (контексти сессия). Ҳар чизи дигар —
// компонентҳои воқеӣ, hook-ҳои воқеӣ, луғати воқеии i18n.
//
// Файл бо `_` сар мешавад ва ба намунаи `*.test.ts?(x)` мувофиқ нест, бинобар
// ин vitest онро ҳамчун тест ҷамъ намекунад.

import type { ApiClient } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type {
  CrmActivity,
  CrmActivityListItem,
  CrmShowing,
  CrmShowingListItem,
  CrmShowingWithWarnings,
  MeResponse,
  Paginated,
} from "@buildhub/types";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../shared/hooks";
import { clearCompanyTimeZoneCache } from "../../calendar/useCompanyTimeZone";
import { clearCrmMembershipCache } from "../pickers";

/** Ҷавоби саҳифабандишуда. */
export function page<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Минтақаи вақти ширкат дар тестҳо — собит ва бо UTC ФАРҚ мекунад (+05:00). */
export const TEST_TIME_ZONE = "Asia/Dushanbe";

/** Enum-ҳо ва ҳолатҳо — ҳамон шакле, ки `/crm/meta/*` бармегардонад. */
export const META_ENUMS = {
  enums: {
    ActivityStatus: [
      { value: "planned", label: "Planned" },
      { value: "in_progress", label: "In progress" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
      { value: "missed", label: "Missed" },
    ],
    ShowingStatus: [
      { value: "scheduled", label: "Scheduled" },
      { value: "confirmed", label: "Confirmed" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
      { value: "no_show", label: "No show" },
      { value: "rescheduled", label: "Rescheduled" },
    ],
    LeadPriority: [
      { value: "low", label: "Low" },
      { value: "normal", label: "Normal" },
      { value: "high", label: "High" },
      { value: "urgent", label: "Urgent" },
    ],
    CRMHistorySource: [{ value: "api", label: "API" }],
  },
};

export const META_STATUSES = {
  statuses: {
    activity: META_ENUMS.enums.ActivityStatus,
    showing: META_ENUMS.enums.ShowingStatus,
  },
};

/** Луғати навъҳои фаъолият — сатри воқеии `/crm/activity-types/`. */
export const ACTIVITY_TYPE_ROW = {
  id: "type-1",
  company: "company-1",
  is_global: false,
  code: "call",
  name: "Занг",
  description: "",
  is_active: true,
  sort_order: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

/** Сатри рӯйхати фаъолият бо ҳамаи майдонҳои сервер. */
export function makeActivityRow(
  overrides: Partial<CrmActivityListItem> = {}
): CrmActivityListItem {
  return {
    id: "act-1",
    activity_type: "type-1",
    activity_type_code: "call",
    activity_type_name: "Занг",
    subject: "Занги аввал",
    status: "planned",
    priority: "normal",
    assigned_to: "user-1",
    assigned_to_name: "Алишер Каримов",
    contact: "contact-1",
    contact_name: "Фирӯза Раҳимова",
    lead: null,
    lead_title: "",
    opportunity: null,
    opportunity_title: "",
    scheduled_start: "2026-07-28T05:00:00Z",
    scheduled_end: "2026-07-28T06:00:00Z",
    is_private: false,
    is_overdue: false,
    created_at: "2026-07-20T05:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

/** Фаъолияти пурра. */
export function makeActivity(overrides: Partial<CrmActivity> = {}): CrmActivity {
  return {
    id: "act-1",
    contact: "contact-1",
    lead: null,
    opportunity: null,
    reservation_id: null,
    activity_type: "type-1",
    subject: "Занги аввал",
    description: "Тафсилот",
    status: "planned",
    priority: "normal",
    assigned_to: "user-1",
    created_by: "user-1",
    scheduled_start: "2026-07-28T05:00:00Z",
    scheduled_end: "2026-07-28T06:00:00Z",
    completed_at: null,
    cancelled_at: null,
    outcome: "",
    next_action: "",
    next_action_at: null,
    location: "Душанбе",
    meeting_link: "",
    external_reference: "",
    is_private: false,
    reminder_sent_at: null,
    overdue_marked_at: null,
    created_at: "2026-07-20T05:00:00Z",
    updated_at: "2026-07-20T05:00:00Z",
    row_version: 3,
    is_overdue: false,
    ...overrides,
  };
}

/** Сатри рӯйхати намоиш. */
export function makeShowingRow(
  overrides: Partial<CrmShowingListItem> = {}
): CrmShowingListItem {
  return {
    id: "show-1",
    contact: "contact-1",
    contact_name: "Фирӯза Раҳимова",
    lead: null,
    opportunity: null,
    opportunity_title: "",
    unit: "unit-1",
    unit_number: "101",
    project: "project-1",
    project_name: "Tower A",
    status: "scheduled",
    scheduled_start: "2026-07-28T05:00:00Z",
    scheduled_end: "2026-07-28T06:00:00Z",
    assigned_agent: "user-1",
    agent_name: "Алишер Каримов",
    meeting_location: "Даромадгоҳи 2",
    created_at: "2026-07-20T05:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

/** Намоиши пурра. */
export function makeShowing(overrides: Partial<CrmShowing> = {}): CrmShowing {
  return {
    id: "show-1",
    contact: "contact-1",
    lead: null,
    opportunity: null,
    unit: "unit-1",
    scheduled_start: "2026-07-28T05:00:00Z",
    scheduled_end: "2026-07-28T06:00:00Z",
    assigned_agent: "user-1",
    status: "scheduled",
    meeting_location: "Даромадгоҳи 2",
    customer_comment: "",
    agent_comment: "",
    outcome: "",
    next_step: "",
    reminder_sent_at: null,
    created_by: "user-1",
    created_at: "2026-07-20T05:00:00Z",
    updated_at: "2026-07-20T05:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

/** Ҷавоби mutation-и намоиш — ҳамеша бо `warnings`. */
export function withWarnings(
  showing: CrmShowing,
  warnings: CrmShowingWithWarnings["warnings"] = []
): CrmShowingWithWarnings {
  return { ...showing, warnings };
}

/** Профили корбари ҷорӣ — барои намуди «Вазифаҳои ман». */
export function makeMe(userId = "user-1"): MeResponse {
  return {
    user: {
      id: userId,
      email: "agent@example.com",
      phone: "",
      first_name: "Алишер",
      last_name: "Каримов",
      full_name: "Алишер Каримов",
      preferred_language: "tg",
      timezone: TEST_TIME_ZONE,
      is_active: true,
    },
    current_company_id: "company-1",
    permissions: [],
    companies: [],
  };
}

/**
 * Дубли `crm.dictionaries` — ҳафт дархосте, ки `useCrmDictionaries` мефиристад.
 *
 * Бе ҳамаи ҳафт `Promise.all` рад мешавад ва саҳифа бе луғат мемонад: ҳолати
 * воқеӣ, вале дар тест он камбудиро пинҳон мекард.
 */
export function dictionariesStub(): Record<string, unknown> {
  const empty = () => Promise.resolve(page([]));
  return {
    leadSources: { list: empty },
    dealStages: { list: empty },
    lostReasons: { list: empty },
    activityTypes: { list: () => Promise.resolve(page([ACTIVITY_TYPE_ROW])) },
    salesTeams: { list: empty },
    meta: {
      enums: () => Promise.resolve(META_ENUMS),
      statuses: () => Promise.resolve(META_STATUSES),
    },
  };
}

/** Ҳамаи қисмҳои клиент, ки саҳифаҳои ман даъват мекунанд. */
export interface CrmClientParts {
  activities?: Record<string, unknown>;
  showings?: Record<string, unknown>;
  dictionaries?: Record<string, unknown>;
  /**
   * Доменҳои ҳамсоя — барои табдили ID-и query string ба НОМИ намоиш.
   *
   * Саҳифаи намоишҳо метавонад бо контексти тайёр (`?unit=..&contact=..`)
   * кушода шавад ва он гоҳ номҳоро аз ҳамин домен мегирад.
   */
  contacts?: Record<string, unknown>;
  leads?: Record<string, unknown>;
  opportunities?: Record<string, unknown>;
  /** `crm.reservations.contact` — номи муштарӣ барои саҳифаи тафсилот. */
  reservations?: Record<string, unknown>;
  /** Методҳои сатҳи болои `ApiClient` (Phase 1-2). */
  root?: Record<string, unknown>;
}

/**
 * Клиенти сохта.
 *
 * ЯГОНА cast-и тамоми тестҳо маҳз дар ҳамин ҷост ва он қасдан аст: `ApiClient`
 * майдонҳои private дорад ва объекти оддӣ ба он сохторан мувофиқ шуда
 * наметавонад. Ҳамон қароре, ки дар `components/__tests__/_harness/stubs.ts`.
 */
export function makeCrmAuthState(
  parts: CrmClientParts,
  options: { permissions?: readonly string[]; me?: MeResponse | null } = {}
): AuthState {
  const client = {
    crm: {
      activities: {
        lookups: {
          contacts: () => Promise.resolve(page([])),
          leads: () => Promise.resolve(page([])),
          opportunities: () => Promise.resolve(page([])),
        },
        notes: { list: () => Promise.resolve(page([])) },
        timeline: { list: () => Promise.resolve(page([])) },
        calendarSettings: () => Promise.resolve({ timezone: TEST_TIME_ZONE }),
        ...parts.activities,
      },
      showings: {
        lookups: {
          contacts: () => Promise.resolve(page([])),
          leads: () => Promise.resolve(page([])),
          opportunities: () => Promise.resolve(page([])),
        },
        ...parts.showings,
      },
      // Саҳифаи тафсилоти намоиш номи объект ва муштариро ҶУДО мепурсад:
      // `ShowingSerializer` танҳо ID-ҳои хом медиҳад ва то ислоҳ маҳз онҳо
      // ҳамчун матни истинод чоп мешуданд. Дубли пешфарз ҳамеша холӣ аст —
      // саҳифа он гоҳ ба ID бармегардад ва ҳеҷ тест намешиканад.
      reservations: {
        contact: () => Promise.resolve({ id: "", display_name: "", contact_type: "person" }),
        ...parts.reservations,
      },
      contacts: parts.contacts ?? {},
      leads: parts.leads ?? {},
      opportunities: parts.opportunities ?? {},
      dictionaries: parts.dictionaries ?? dictionariesStub(),
    },
    memberships: () => Promise.resolve(page([])),
    projects: () => Promise.resolve(page([])),
    listUnits: () => Promise.resolve(page([])),
    getUnit: () => Promise.resolve({ id: "", number: "" }),
    ...parts.root,
  };

  return {
    ...makeAuthState({ permissions: options.permissions ?? [] }),
    client: client as unknown as ApiClient,
    me: options.me ?? null,
  };
}

/**
 * Кэшҳои сатҳи модулро тоза мекунад.
 *
 * Онҳо қасдан берун аз React зиндагӣ мекунанд (луғат, минтақаи вақт, рӯйхати
 * аъзоён), бинобар ин байни тестҳои ҲАМИН файл мемонанд ва натиҷаро ба ҳам
 * мепайванданд. `beforeEach` онҳоро тоза мекунад.
 */
export function resetCrmCaches(): void {
  clearCrmDictionariesCache();
  clearCompanyTimeZoneCache();
  clearCrmMembershipCache();
}

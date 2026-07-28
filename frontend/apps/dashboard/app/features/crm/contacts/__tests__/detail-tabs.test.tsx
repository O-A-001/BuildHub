// Тестҳои tab-ҳои рӯйхати саҳифаи тафсилоти контакт.
//
// Диққати асосӣ на ба «render шуд», балки ба ҚАРОРДОДИ ШАБАКА аст:
//   1. tab-и фаъол маҳз ҳамон endpoint-и худро бо филтри `contact` мезанад;
//   2. tab-и ғайрифаъол ҲЕҶ дархост намефиристад (кушодани контакт набояд чор
//      рӯйхатро якбора кашад);
//   3. ҳолатҳои «холӣ» ва «хато» матни фаҳмо доранд;
//   4. саҳифабандӣ саҳифаи навро ВОҚЕАН мепурсад ва ҳолат дар URL мемонад;
//   5. бе иҷозати домен tab на пайванд дорад ва на дархост — ба ҷои он ҳолати
//      возеҳи «дастрасӣ нест».
//
// Мисли `detail.test.tsx` ҳеҷ hook ва ҳеҷ компонент mock карда намешавад:
// иваз танҳо дар САРҲАДИ ШАБАКА аст (`CrmHttp`-и санҷишӣ), бинобар ин коди
// воқеии `packages/api-client/src/crm/*` иҷро мешавад ва роҳ, филтр ва
// саҳифабандӣ воқеан санҷида мешаванд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  CrmActivityListItem,
  OpportunityListItem,
  ReservationListItem,
} from "@buildhub/types";
import {
  currentUrl,
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  apiError,
  contactDetail,
  page as paginated,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type CrmRoute,
  type RecordedCall,
} from "./_support";
import ContactDetailPage from "../../../../(protected)/crm/contacts/[contactId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Роҳҳои ВОҚЕИИ ҳар домен — ҳамон сатрҳое, ки `api-client` мезанад. */
const CONTACT_PATH = "/crm/contacts/c-1/";
const LEADS_PATH = "/crm/leads/";
const OPPORTUNITIES_PATH = "/crm/opportunities/";
const ACTIVITIES_PATH = "/crm/activities/";
const RESERVATIONS_PATH = "/reservations/";

const ALL_PERMISSIONS = [
  "crm_contact.view",
  "crm_lead.view",
  "crm_opportunity.view",
  "crm_activity.view",
  "reservation.view",
];

/**
 * Луғатҳои enum-и ин файл.
 *
 * `dictionaryRoutes()`-и муштарак `OpportunityStatus`/`ReservationStatus`
 * надорад, ва бе онҳо нишонаи ҳолат матни «номаълум» мегирифт. Роҳҳои ин ҷо
 * ПЕШ аз роҳҳои муштарак меоянд ва онҳоро бекор мекунанд.
 */
const META_ROUTES: CrmRoute[] = [
  {
    method: "GET",
    path: "/crm/meta/enums/",
    respond: () => ({
      enums: {
        ContactType: [{ value: "person", label: "Шахс" }],
        PreferredLanguage: [{ value: "tg", label: "Тоҷикӣ" }],
        LeadStatus: [{ value: "new", label: "Нав" }],
        LeadPriority: [{ value: "normal", label: "Муқаррарӣ" }],
        OpportunityStatus: [{ value: "open", label: "Кушода" }],
        ReservationStatus: [{ value: "active", label: "Фаъол" }],
      },
    }),
  },
  {
    method: "GET",
    path: "/crm/meta/statuses/",
    respond: () => ({
      statuses: { activity: [{ value: "planned", label: "Ба нақша гирифташуда" }] },
    }),
  },
];

const CONTACT_ROUTE: CrmRoute = {
  method: "GET",
  path: CONTACT_PATH,
  respond: () => contactDetail(),
};

// --- сохторҳои домен ----------------------------------------------------------

function opportunityListItem(
  overrides: Partial<OpportunityListItem> = {}
): OpportunityListItem {
  return {
    id: "o-1",
    lead: null,
    lead_title: "",
    contact: "c-1",
    contact_name: "Алиев Карим",
    title: "Хонаи семоҳа — deal",
    stage: "stage-1",
    stage_name: "Гуфтушунид",
    stage_code: "negotiation",
    status: "open",
    priority: "normal",
    assigned_to: null,
    assigned_to_name: "",
    sales_team: null,
    sales_team_name: "",
    estimated_value: "250000.00",
    weighted_value: "125000.00",
    probability_percent: 50,
    currency: "TJS",
    expected_close_date: "2026-09-01",
    primary_project: null,
    primary_project_name: "",
    primary_unit: null,
    primary_unit_number: "",
    stage_entered_at: "2026-05-10T10:00:00Z",
    created_at: "2026-05-01T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

function activityListItem(
  overrides: Partial<CrmActivityListItem> = {}
): CrmActivityListItem {
  return {
    id: "a-1",
    activity_type: "at-1",
    activity_type_code: "call",
    activity_type_name: "Занг",
    subject: "Занги аввал ба муштарӣ",
    status: "planned",
    priority: "normal",
    assigned_to: null,
    assigned_to_name: "",
    contact: "c-1",
    contact_name: "Алиев Карим",
    lead: null,
    lead_title: "",
    opportunity: null,
    opportunity_title: "",
    scheduled_start: "2026-06-01T09:00:00Z",
    scheduled_end: "2026-06-01T09:30:00Z",
    is_private: false,
    is_overdue: false,
    created_at: "2026-05-01T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

function reservationListItem(
  overrides: Partial<ReservationListItem> = {}
): ReservationListItem {
  return {
    id: "r-1",
    reservation_number: "RES-2026-000123",
    status: "active",
    reservation_type: "soft_hold",
    unit: "u-1",
    unit_number: "101",
    project_name: "Бурҷи А",
    contact: "c-1",
    contact_name: "Алиев Карим",
    lead: null,
    opportunity: null,
    assigned_to: null,
    agent_name: "",
    hold_started_at: "2026-05-20T10:00:00Z",
    hold_expires_at: "2026-05-23T10:00:00Z",
    confirmed_at: null,
    currency: "TJS",
    final_price_snapshot: "460000.00",
    created_at: "2026-05-20T10:00:00Z",
    updated_at: "2026-05-20T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

// --- ёварон -------------------------------------------------------------------

function countCalls(calls: readonly RecordedCall[], path: string): number {
  return calls.filter((call) => call.path === path).length;
}

function lastCall(calls: readonly RecordedCall[], path: string): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === path);
}

/** Саҳифаи контактро дар tab-и додашуда мекушояд. */
function openTab(
  tab: string,
  options: { routes?: CrmRoute[]; permissions?: readonly string[] } = {}
): { calls: RecordedCall[] } {
  const { routes = [], permissions = ALL_PERMISSIONS } = options;
  resetNavigation(tab === "overview" ? "/crm/contacts/c-1" : `/crm/contacts/c-1?tab=${tab}`);
  setTestParams({ contactId: "c-1" });

  const { auth: state, calls } = setupCrm({
    permissions,
    routes: [...META_ROUTES, CONTACT_ROUTE, ...routes],
  });
  auth.state = state;

  renderCrm(<ContactDetailPage />);
  return { calls };
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1");
  setTestParams({ contactId: "c-1" });
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Tab-ҳои саҳифаи контакт — Deal-ҳо", () => {
  it("маълумотро бо филтри `contact` мегирад ва сутунҳоро аз майдонҳои намоишӣ месозад", async () => {
    const { calls } = openTab("opportunities", {
      routes: [
        {
          method: "GET",
          path: OPPORTUNITIES_PATH,
          respond: () => paginated([opportunityListItem()]),
        },
      ],
    });

    expect(await screen.findByText("Хонаи семоҳа — deal")).toBeInTheDocument();
    // Номи марҳила аз ҳамон сатри рӯйхат меояд — ҳеҷ дархости иловагӣ.
    expect(screen.getByText("Гуфтушунид")).toBeInTheDocument();
    // Ҳолат ҳамчун МАТН, на ҳамчун коди хом. Луғат ҷудо бор мешавад, бинобар ин
    // интизорӣ ҳатмист.
    expect(await screen.findByText("Кушода")).toBeInTheDocument();
    expect(screen.queryByText("open")).not.toBeInTheDocument();

    expect(lastCall(calls, OPPORTUNITIES_PATH)?.params).toMatchObject({
      contact: "c-1",
      page: 1,
      page_size: 10,
    });
  });

  it("ҳангоми фаъол будани як tab дархости tab-ҳои дигар намеравад", async () => {
    const { calls } = openTab("opportunities", {
      routes: [
        {
          method: "GET",
          path: OPPORTUNITIES_PATH,
          respond: () => paginated([opportunityListItem()]),
        },
      ],
    });

    await screen.findByText("Хонаи семоҳа — deal");

    expect(countCalls(calls, OPPORTUNITIES_PATH)).toBe(1);
    expect(countCalls(calls, LEADS_PATH)).toBe(0);
    expect(countCalls(calls, ACTIVITIES_PATH)).toBe(0);
    expect(countCalls(calls, RESERVATIONS_PATH)).toBe(0);
  });

  it("саҳифаи навбатиро ВОҚЕАН мепурсад ва рақами онро дар URL нигоҳ медорад", async () => {
    const { calls } = openTab("opportunities", {
      routes: [
        {
          method: "GET",
          path: OPPORTUNITIES_PATH,
          respond: ({ params }) =>
            paginated(
              [opportunityListItem({ id: `o-${String(params.page ?? 1)}` })],
              25
            ),
        },
      ],
    });

    await screen.findByText("Хонаи семоҳа — deal");

    await userEvent.click(screen.getByRole("button", { name: t("common.next") }));

    await waitFor(() =>
      expect(lastCall(calls, OPPORTUNITIES_PATH)?.params).toMatchObject({
        contact: "c-1",
        page: 2,
        page_size: 10,
      })
    );

    // Ҳолати саҳифа дар URL мемонад — пайванд фиристодашаванда аст ва тугмаи
    // «бозгашт»-и браузер кор мекунад.
    expect(currentUrl()).toBe("/crm/contacts/c-1?tab=opportunities&opportunityPage=2");
  });
});

describe("Tab-ҳои саҳифаи контакт — Фаъолиятҳо", () => {
  it("рӯйхатро бо филтри `contact` мегирад", async () => {
    const { calls } = openTab("activities", {
      routes: [
        {
          method: "GET",
          path: ACTIVITIES_PATH,
          respond: () => paginated([activityListItem()]),
        },
      ],
    });

    expect(await screen.findByText("Занги аввал ба муштарӣ")).toBeInTheDocument();
    expect(screen.getByText("Занг")).toBeInTheDocument();
    expect(await screen.findByText("Ба нақша гирифташуда")).toBeInTheDocument();

    expect(lastCall(calls, ACTIVITIES_PATH)?.params).toMatchObject({
      contact: "c-1",
      page: 1,
      page_size: 10,
    });
    expect(countCalls(calls, OPPORTUNITIES_PATH)).toBe(0);
  });

  it("ҳолати холиро бо матни фаҳмо нишон медиҳад", async () => {
    openTab("activities", {
      routes: [
        { method: "GET", path: ACTIVITIES_PATH, respond: () => paginated([]) },
      ],
    });

    expect(await screen.findByText(t("crm.contacts.activities.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.contacts.activities.emptyHint"))).toBeInTheDocument();
  });
});

describe("Tab-ҳои саҳифаи контакт — Бандҳо", () => {
  it("рӯйхатро аз роҳи БЕ префикси `crm/` мегирад", async () => {
    const { calls } = openTab("reservations", {
      routes: [
        {
          method: "GET",
          path: RESERVATIONS_PATH,
          respond: () => paginated([reservationListItem()]),
        },
      ],
    });

    expect(await screen.findByText("RES-2026-000123")).toBeInTheDocument();
    expect(screen.getByText("101")).toBeInTheDocument();
    expect(screen.getByText("Бурҷи А")).toBeInTheDocument();
    expect(await screen.findByText("Фаъол")).toBeInTheDocument();

    expect(lastCall(calls, RESERVATIONS_PATH)?.params).toMatchObject({
      contact: "c-1",
      page: 1,
      page_size: 10,
    });
  });

  it("хатои серверро бо тугмаи такрор нишон медиҳад", async () => {
    openTab("reservations", {
      routes: [
        {
          method: "GET",
          path: RESERVATIONS_PATH,
          respond: () => {
            throw apiError(500, "internal_error");
          },
        },
      ],
    });

    expect(await screen.findByText(t("crm.errors.internal_error"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("crm.common.retry") })).toBeInTheDocument();
  });
});

describe("Tab-ҳои саҳифаи контакт — иҷозат", () => {
  it("бе иҷозати домен пайванди tab умуман нест", async () => {
    openTab("overview", { permissions: ["crm_contact.view"] });

    await screen.findByRole("heading", { name: "Алиев Карим" });

    expect(
      screen.queryByRole("link", { name: t("crm.contacts.tab.opportunities") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: t("crm.contacts.tab.activities") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: t("crm.contacts.tab.reservations") })
    ).not.toBeInTheDocument();
  });

  it("бо иҷозат ҳамаи ҳафт tab дар навигатсия ҳастанд", async () => {
    openTab("overview", {
      permissions: [...ALL_PERMISSIONS, "crm_attachment.view"],
    });

    await screen.findByRole("heading", { name: "Алиев Карим" });

    for (const key of [
      "overview",
      "leads",
      "opportunities",
      "activities",
      "reservations",
      "files",
      "timeline",
    ]) {
      expect(
        screen.getByRole("link", { name: t(`crm.contacts.tab.${key}`) })
      ).toBeInTheDocument();
    }
  });

  it("суроғаи мустақими tab-и бе иҷозат ҳолати «дастрасӣ нест» медиҳад ва дархост намефиристад", async () => {
    const { calls } = openTab("opportunities", {
      permissions: ["crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: OPPORTUNITIES_PATH,
          respond: () => paginated([opportunityListItem()]),
        },
      ],
    });

    expect(await screen.findByText(t("crm.permissions.denied"))).toBeInTheDocument();
    expect(countCalls(calls, OPPORTUNITIES_PATH)).toBe(0);
  });
});

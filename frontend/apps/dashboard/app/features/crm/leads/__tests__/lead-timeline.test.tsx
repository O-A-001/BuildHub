// Тестҳои саҳифаи хронологияи lead ва саҳифаи сохтани lead.
//
// Ин ду маршрут ягона маршрутҳои CRM буданд, ки мантиқи ВОҚЕӢ доштанд ва ҳеҷ
// тест онҳоро ламс намекард. Маҳз ҳамон мантиқ ин ҷо санҷида мешавад:
//
//   1. ХРОНОЛОГИЯ — `GET /crm/timeline/?lead=<id>` (backend endpoint-и
//      «timeline-и lead» надорад) ва ҶАМЪШАВИИ саҳифаҳо. Ҷамъшавӣ дар саҳифа
//      бо муқоисаи ИДЕНТИТЕТИ объект иҷро мешавад, на бо рақами `page`: пас аз
//      пахши «Рӯйдодҳои қаблӣ» як render ҳаст, ки дар он `page` аллакай 2,
//      вале `data` ҳанӯз ҷавоби саҳифаи 1 аст (`keepPreviousData`) — такя ба
//      `page` сатрҳои саҳифаи 1-ро ДУ БОР илова мекард;
//   2. САҲИФАИ НАВ — `?contact=<id>` тамосро пешакӣ интихоб мекунад ва номи
//      онро бо дархости ВОҚЕӢ мегирад (дар URL танҳо UUID аст, ва UUID-и хом ба
//      корбар нишон дода намешавад). Бе `?contact=` ҳеҷ дархости тамос намеравад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { TimelineEvent } from "@buildhub/types";
import {
  resetNavigation,
  setTestLocation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  contactDetail,
  leadDetail,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "../../contacts/__tests__/_support";
import LeadTimelinePage from "../../../../(protected)/crm/leads/[leadId]/timeline/page";
import NewLeadPage from "../../../../(protected)/crm/leads/new/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const LEAD_PATH = "/crm/leads/l-1/";
const TIMELINE_PATH = "/crm/timeline/";

function event(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    event_type: "lead.created",
    occurred_at: "2026-05-02T10:00:00Z",
    actor: { id: "u-1", display_name: "Собиров Ф." },
    subject: { type: "lead", id: "l-1" },
    summary: "Lead сохта шуд",
    metadata: {},
    ...overrides,
  };
}

function callsTo(calls: readonly RecordedCall[], path: string): RecordedCall[] {
  return calls.filter((call) => call.path === path);
}

afterEach(() => {
  vi.clearAllMocks();
});

// --- хронологияи lead --------------------------------------------------------

describe("Хронологияи lead", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads/l-1/timeline");
    setTestParams({ leadId: "l-1" });
    resetCrmCaches();
  });

  it("лентаро аз `/crm/timeline/` бо филтри `lead` мегирад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        { method: "GET", path: TIMELINE_PATH, respond: () => page([event()]) },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);

    expect(await screen.findByText("Lead сохта шуд")).toBeInTheDocument();
    // Роҳи ҷудогонаи «timeline-и lead» вуҷуд надорад — филтр меравад.
    expect(callsTo(calls, TIMELINE_PATH)[0]?.params).toMatchObject({ lead: "l-1", page: 1 });
    expect(callsTo(calls, "/crm/leads/l-1/timeline/")).toHaveLength(0);
  });

  it("навъи рӯйдодро тарҷума мекунад ва коди хомро нишон намедиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        {
          method: "GET",
          path: TIMELINE_PATH,
          respond: () => page([event({ event_type: "lead.qualified", summary: "" })]),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);

    expect(
      await screen.findByText(t("crm.timeline.event.lead.qualified"))
    ).toBeInTheDocument();
    expect(screen.queryByText("lead.qualified")).not.toBeInTheDocument();
  });

  it("ҳолати холиро бо матни домен нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        { method: "GET", path: TIMELINE_PATH, respond: () => page([]) },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);

    expect(await screen.findByText(t("crm.leads.timeline.empty"))).toBeInTheDocument();
    // Тугмаи «боз» дар рӯйхати холӣ маъно надорад.
    expect(screen.queryByRole("button", { name: t("crm.timeline.loadMore") })).toBeNull();
  });

  it("«Рӯйдодҳои қаблӣ» сатрҳоро ИЛОВА мекунад ва ҳеҷ сатрро такрор намекунад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        {
          method: "GET",
          path: TIMELINE_PATH,
          respond: ({ params }) =>
            params.page === 1
              ? page([event({ summary: "Рӯйдоди аввал" })], 2, "next")
              : page([event({ summary: "Рӯйдоди дуюм" })], 2),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);
    await screen.findByText("Рӯйдоди аввал");

    await userEvent.click(screen.getByRole("button", { name: t("crm.timeline.loadMore") }));

    await waitFor(() => expect(screen.getByText("Рӯйдоди дуюм")).toBeInTheDocument());
    // Маҳз ин ҷо камбудии «ду бор илова» намоён мешуд: сатри саҳифаи 1 бояд
    // ЯК нусха бошад, на ду.
    expect(screen.getAllByText("Рӯйдоди аввал")).toHaveLength(1);
    expect(callsTo(calls, TIMELINE_PATH).map((call) => call.params?.page)).toEqual([1, 2]);
  });

  it("вақте саҳифаи охирин расид, тугмаи «боз» нест мешавад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        {
          method: "GET",
          path: TIMELINE_PATH,
          respond: ({ params }) =>
            params.page === 1
              ? page([event({ summary: "Рӯйдоди аввал" })], 2, "next")
              : page([event({ summary: "Рӯйдоди дуюм" })], 2),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);
    await screen.findByText("Рӯйдоди аввал");
    await userEvent.click(screen.getByRole("button", { name: t("crm.timeline.loadMore") }));

    await screen.findByText("Рӯйдоди дуюм");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: t("crm.timeline.loadMore") })).toBeNull()
    );
  });

  it("хатои лента бо тугмаи такрор нишон дода мешавад", async () => {
    let attempt = 0;
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        {
          method: "GET",
          path: TIMELINE_PATH,
          respond: () => {
            attempt += 1;
            if (attempt === 1) throw new Error("сервер афтод");
            return page([event({ summary: "Баъди такрор" })]);
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);

    const retry = await screen.findByRole("button", { name: t("crm.common.retry") });
    await userEvent.click(retry);

    expect(await screen.findByText("Баъди такрор")).toBeInTheDocument();
    expect(callsTo(calls, TIMELINE_PATH).length).toBeGreaterThan(1);
  });

  it("бе иҷозати `crm_lead.view` ҳеҷ рӯйдод ба экран намеояд", async () => {
    const { auth: state } = setupCrm({
      permissions: [],
      routes: [
        { method: "GET", path: LEAD_PATH, respond: () => leadDetail() },
        {
          method: "GET",
          path: TIMELINE_PATH,
          respond: () => page([event({ summary: "Набояд намоён шавад" })]),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadTimelinePage />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    // Гейт ПЕШ аз лента истодааст: ҳатто агар сервер маълумот диҳад (дар
    // амал 403 медиҳад), он ба DOM намерасад.
    expect(screen.queryByText("Набояд намоён шавад")).not.toBeInTheDocument();
  });
});

// --- саҳифаи сохтани lead ----------------------------------------------------

describe("Саҳифаи сохтани lead", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads/new");
    setTestParams({});
    resetCrmCaches();
  });

  it("бе `?contact=` ҳеҷ дархости тамос намефиристад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.create", "crm_contact.view"],
    });
    auth.state = state;

    renderCrm(<NewLeadPage />);

    expect(
      await screen.findByRole("heading", { name: t("crm.leads.newTitle") })
    ).toBeInTheDocument();
    expect(callsTo(calls, "/crm/contacts/c-1/")).toHaveLength(0);
  });

  it("`?contact=` тамосро мегирад ва НОМИ онро нишон медиҳад, на UUID", async () => {
    setTestLocation("/crm/leads/new?contact=c-1");
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.create", "crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/c-1/",
          respond: () => contactDetail({ id: "c-1", display_name: "Алиев Карим" }),
        },
      ],
    });
    auth.state = state;

    renderCrm(<NewLeadPage />);

    expect(await screen.findByText("Алиев Карим")).toBeInTheDocument();
    expect(callsTo(calls, "/crm/contacts/c-1/")).toHaveLength(1);
    // UUID-и хом ҳеҷ гоҳ ба корбар намерасад.
    expect(screen.queryByText("c-1")).not.toBeInTheDocument();
  });

  it("бе иҷозати `crm_lead.create` форма умуман нест", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_contact.view"] });
    auth.state = state;

    renderCrm(<NewLeadPage />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("crm.common.save") })).toBeNull();
  });
});

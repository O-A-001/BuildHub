// Тестҳои экранҳои нуқс (`/field/defects` ва `/field/defects/[id]`).
//
// Даъвоҳо:
//
//   1. филтрҳо ба СЕРВЕР мераванд (`overdue`, `is_open`, `severity_in`,
//      `assigned_to`) — вагарна `count`-и саҳифабандӣ дурӯғ мешуд ва тамоми
//      рӯйхати лоиҳа аз интернети сайт мегузашт;
//   2. амалҳо аз `GET /{id}/allowed-actions/` меоянд ва ҳеҷ ҷадвали frontend-ӣ
//      вуҷуд надорад — тест рӯйхати ғайриоддиеро медиҳад;
//   3. `verify` бе `construction.approve` тугма НАДОРАД, вале бо он ҳаст;
//   4. `requires_reason` сабабро дар МИЗОҶ ҳатмӣ мекунад;
//   5. «Ҳал шуд» бе далели БАЪД шарҳро талаб мекунад — ҳисоб аз рӯйхати
//      далелҳои СЕРВЕР меояд;
//   6. 409 диалоги ихтилофро мекушояд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  ConstructionDefect,
  ConstructionDefectListItem,
  DefectAllowedAction,
  DefectEvidence,
} from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import { FieldDefectsView } from "../views/defects-view";
import { FieldDefectDetailView } from "../views/defect-detail-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PROJECT_ID = "p-1";
const DEFECT_ID = "df-1";
const USER_ID = "u-1";

function makeDefect(overrides: Partial<ConstructionDefect> = {}): ConstructionDefect {
  return {
    id: DEFECT_ID,
    short_code: "DF-0001",
    project: PROJECT_ID,
    location: "loc-1",
    location_label: "Блок А · Ошёнаи 3",
    source_inspection: null,
    source_task: null,
    title: "Тарқиши девор",
    description: "Дар назди тиреза",
    category: "structural",
    severity: "high",
    priority: "high",
    status: "assigned",
    assigned_to: "u-2",
    assigned_to_name: "Салим",
    responsible_party: "СМУ-5",
    responsible_party_kind: "subcontractor",
    due_date: "2026-08-20",
    is_overdue: false,
    detected_at: "2026-08-10T09:00:00Z",
    resolved_at: null,
    resolved_by: null,
    verified_at: null,
    verified_by: null,
    resolution_note: "",
    reopened_count: 0,
    archived_at: null,
    created_at: "2026-08-10T09:00:00Z",
    updated_at: "2026-08-11T09:00:00Z",
    row_version: 5,
    ...overrides,
  };
}

function listRow(): ConstructionDefectListItem {
  const full = makeDefect();
  return {
    id: full.id,
    short_code: full.short_code,
    project: full.project,
    project_name: "Tower A",
    location: full.location,
    location_label: full.location_label,
    title: full.title,
    category: full.category,
    severity: full.severity,
    priority: full.priority,
    status: full.status,
    assigned_to: full.assigned_to,
    assigned_to_name: full.assigned_to_name,
    due_date: full.due_date,
    detected_at: full.detected_at,
    reopened_count: full.reopened_count,
    archived_at: full.archived_at,
    row_version: full.row_version,
  };
}

interface DetailOptions {
  defect?: ConstructionDefect;
  actions?: readonly DefectAllowedAction[];
  evidence?: readonly DefectEvidence[];
  permissions?: readonly string[];
  api?: Record<string, unknown>;
}

interface DetailHarness {
  resolve: ReturnType<typeof vi.fn>;
  verify: ReturnType<typeof vi.fn>;
  reopen: ReturnType<typeof vi.fn>;
  assign: ReturnType<typeof vi.fn>;
  changeStatus: ReturnType<typeof vi.fn>;
}

function mountDetail(options: DetailOptions = {}): DetailHarness {
  const {
    defect = makeDefect(),
    actions = [],
    evidence = [],
    permissions = ["construction.view", "construction.manage"],
  } = options;

  const harness: DetailHarness = {
    resolve: vi.fn(() => Promise.resolve(defect)),
    verify: vi.fn(() => Promise.resolve(defect)),
    reopen: vi.fn(() => Promise.resolve(defect)),
    assign: vi.fn(() => Promise.resolve(defect)),
    changeStatus: vi.fn(() => Promise.resolve(defect)),
  };

  const client = {
    construction: {
      defects: {
        list: vi.fn(),
        get: vi.fn(() => Promise.resolve(defect)),
        create: vi.fn(),
        allowedActions: vi.fn(() => Promise.resolve([...actions])),
        listEvidence: vi.fn(() => Promise.resolve([...evidence])),
        history: vi.fn(() => Promise.resolve([])),
        requestEvidenceUpload: vi.fn(),
        completeEvidence: vi.fn(),
        ...harness,
        ...(options.api ?? {}),
      },
      locations: { list: vi.fn(() => Promise.resolve(paginated([]))) },
    },
  };

  auth.state = {
    ...makeAuthState({ permissions, client: client as never }),
    me: { user: { id: USER_ID }, companies: [] } as unknown as AuthState["me"],
  };

  renderWithLocale(<FieldDefectDetailView defectId={DEFECT_ID} />);
  return harness;
}

beforeEach(() => {
  resetNavigation("/field/defects");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Филтрҳо — дар СЕРВЕР
// =============================================================================

describe("нуқс · филтрҳо", () => {
  function mountList(): ReturnType<typeof vi.fn> {
    const list = vi.fn(() => Promise.resolve(paginated([listRow()])));
    const client = {
      projects: () => Promise.resolve(paginated([{ id: PROJECT_ID, name: "Tower A", code: "TWR" }])),
      construction: {
        defects: {
          list,
          get: vi.fn(),
          create: vi.fn(),
          assign: vi.fn(),
          resolve: vi.fn(),
          verify: vi.fn(),
          reopen: vi.fn(),
          changeStatus: vi.fn(),
          history: vi.fn(),
          allowedActions: vi.fn(),
          listEvidence: vi.fn(),
          requestEvidenceUpload: vi.fn(),
          completeEvidence: vi.fn(),
        },
        locations: { list: vi.fn(() => Promise.resolve(paginated([]))) },
      },
    };
    auth.state = {
      ...makeAuthState({ permissions: ["construction.view"], client: client as never }),
      me: { user: { id: USER_ID }, companies: [] } as unknown as AuthState["me"],
    };
    renderWithLocale(<FieldDefectsView />);
    return list;
  }

  it("филтри пешфарз «танҳо кушодаҳо» аст ва ба сервер меравад", async () => {
    const list = mountList();
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(list.mock.calls[0]?.[0]).toMatchObject({ is_open: true });
  });

  it("ҳар чор филтр ба параметрҳои ҲАҚИҚИИ backend табдил меёбад", async () => {
    const list = mountList();
    await waitFor(() => expect(list).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: t("field.defect.filterOverdue") }));
    fireEvent.click(screen.getByRole("button", { name: t("field.defect.filterSevere") }));
    fireEvent.click(screen.getByRole("button", { name: t("field.defect.filterMine") }));

    await waitFor(() => {
      const last = list.mock.calls.at(-1)?.[0] as Record<string, unknown>;
      expect(last).toMatchObject({
        is_open: true,
        overdue: true,
        // `BaseInFilter` — рӯйхати бо ВЕРГУЛ ҷудошуда.
        severity_in: "high,critical",
        assigned_to: USER_ID,
      });
    });
  });

  it("филтри хомӯшшуда аз дархост БЕРУН меравад", async () => {
    const list = mountList();
    await waitFor(() => expect(list).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: t("field.defect.filterOpen") }));
    await waitFor(() => {
      const last = list.mock.calls.at(-1)?.[0] as Record<string, unknown>;
      expect(last.is_open).toBeUndefined();
    });
  });
});

// =============================================================================
// 2. Амалҳо — аз `allowed-actions/`
// =============================================================================

describe("нуқс · амалҳо аз сервер", () => {
  it("МАҲЗ ҳамон амалҳоро месозад, ки сервер дод", async () => {
    // Дар матритсаи ҳақиқӣ аз `assigned` «қабул» дастрас нест. Ин ҷо сервер
    // онро медиҳад — ва экран онро RENDER мекунад. Нусхаи frontend-ии матритса
    // ин тугмаро ҳеҷ гоҳ намесохт.
    mountDetail({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      actions: [
        {
          action: "verify",
          to_status: "verified",
          requires_reason: false,
          required_permission: "construction.approve",
        },
      ],
    });

    expect(
      await screen.findByRole("button", { name: t("field.defect.action.verify") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("field.defect.action.reopen") })
    ).not.toBeInTheDocument();
  });

  it("`verify` бе иҷозати `construction.approve` тугма НАДОРАД", async () => {
    mountDetail({
      permissions: ["construction.view", "construction.manage"],
      actions: [
        {
          action: "verify",
          to_status: "verified",
          requires_reason: false,
          required_permission: "construction.approve",
        },
      ],
    });

    await screen.findByText(new RegExp(t("field.reporting.noActions")));
    expect(
      screen.queryByRole("button", { name: t("field.defect.action.verify") })
    ).not.toBeInTheDocument();
  });

  it("гузариши ОДДӢ ҳолати ҳадафро дар ном ва дар бадан мебарад", async () => {
    const api = mountDetail({
      actions: [
        {
          action: "status",
          to_status: "in_progress",
          requires_reason: false,
          required_permission: "",
        },
      ],
    });

    const label = `${t("field.defect.action.status")}: ${t("field.defect.status.in_progress")}`;
    fireEvent.click(await screen.findByRole("button", { name: label }));

    await waitFor(() => expect(api.changeStatus).toHaveBeenCalledTimes(1));
    const call = api.changeStatus.mock.calls[0] as unknown[];
    expect(call[1]).toMatchObject({ to_status: "in_progress", expected_version: 5 });
    expect(call[2]).toBe(5);
  });

  it("`requires_reason` сабабро дар МИЗОҶ ҳатмӣ мекунад", async () => {
    const api = mountDetail({
      actions: [
        {
          action: "reopen",
          to_status: "reopened",
          requires_reason: true,
          required_permission: "",
        },
      ],
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.defect.action.reopen") }));
    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.confirm") }));

    expect(await screen.findByText(t("field.reporting.reasonRequired"))).toBeInTheDocument();
    expect(api.reopen).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Сабаб/), { target: { value: "боз кушода шуд" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.confirm") }));

    await waitFor(() => expect(api.reopen).toHaveBeenCalledTimes(1));
    expect(api.reopen.mock.calls[0]?.[1]).toMatchObject({
      reason: "боз кушода шуд",
      expected_version: 5,
    });
  });
});

// =============================================================================
// 3. «Ҳал шуд» — далел Ё шарҳ
// =============================================================================

describe("нуқс · «ҳал шуд»", () => {
  it("бе далели БАЪД шарҳ ҲАТМист ва дархост бе он намеравад", async () => {
    // `services_defect.resolve_defect` «далели баъд Ё шарҳ»-ро талаб мекунад.
    // Сатри `allowed-actions` инро гуфта наметавонад — вале рӯйхати далелҳо
    // (низ аз СЕРВЕР) ҷавоб медиҳад.
    const api = mountDetail({
      evidence: [],
      actions: [
        {
          action: "resolve",
          to_status: "resolved",
          requires_reason: false,
          required_permission: "",
        },
      ],
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.defect.action.resolve") }));
    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.confirm") }));

    expect(await screen.findByText(t("field.reporting.reasonRequired"))).toBeInTheDocument();
    expect(api.resolve).not.toHaveBeenCalled();
  });

  it("бо далели БАЪД шарҳ ихтиёрӣ мешавад ва дархост фавран меравад", async () => {
    const api = mountDetail({
      evidence: [
        {
          id: "ev-1",
          defect: DEFECT_ID,
          kind: "after",
          file: "f-1",
          file_name: "after.jpg",
          file_status: "ready",
          content_type: "image/jpeg",
          caption: "",
          taken_at: null,
          uploaded_by: null,
          created_at: "2026-08-12T10:00:00Z",
        },
      ],
      actions: [
        {
          action: "resolve",
          to_status: "resolved",
          requires_reason: false,
          required_permission: "",
        },
      ],
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.defect.action.resolve") }));
    await waitFor(() => expect(api.resolve).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

// =============================================================================
// 4. Таъини масъул ва ихтилофи версия
// =============================================================================

describe("нуқс · таъин ва ихтилоф", () => {
  it("«Масъул таъин кардан» бе масъул дархост намефиристад", async () => {
    const api = mountDetail({
      defect: makeDefect({ assigned_to: null, assigned_to_name: "" }),
      actions: [
        {
          action: "assign",
          to_status: "assigned",
          requires_reason: false,
          required_permission: "",
        },
      ],
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.defect.action.assign") }));
    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.confirm") }));

    expect(await screen.findByText(t("field.defect.assigneeRequired"))).toBeInTheDocument();
    expect(api.assign).not.toHaveBeenCalled();

    // `selector` ҳатмист: корти бахш ва диалог ҳамон номро дар `aria-label`
    // доранд — маҳз ҳамин ном ба корбар мегӯяд, ки чӣ кушода шуд.
    fireEvent.change(screen.getByLabelText(/^Масъул/, { selector: "input" }), {
      target: { value: "u-7" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.confirm") }));

    await waitFor(() => expect(api.assign).toHaveBeenCalledTimes(1));
    expect(api.assign.mock.calls[0]?.[1]).toMatchObject({
      assigned_to: "u-7",
      expected_version: 5,
    });
  });

  it("409 `stale_version` диалог мекушояд ва такрори худкор намекунад", async () => {
    const reopen = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "Сабт тағйир ёфт.",
          details: null,
          request_id: "req-11",
        })
      )
    );
    mountDetail({
      actions: [
        {
          action: "reopen",
          to_status: "reopened",
          requires_reason: false,
          required_permission: "",
        },
      ],
      api: { reopen },
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.defect.action.reopen") }));

    expect(await screen.findByText(t("field.reporting.conflictTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-11")).toBeInTheDocument();
    expect(reopen).toHaveBeenCalledTimes(1);
  });
});

// Тестҳои «ВАЗИФАҲО» ва детали вазифа.
//
// Даъвои марказӣ: МАТРИТСАИ ГУЗАРИШ дар frontend НЕСТ. Тугмаҳо айнан аз
// `allowed_transitions`-и сервер сохта мешаванд, ва ин ҳам аз рӯи РАФТОР ва ҳам
// аз рӯи МАТНИ САРЧАШМА санҷида мешавад — рафтор танҳо метавонад тасодуфан
// дуруст бошад, агар нусхаи маҳаллӣ бо аслӣ рост омада бошад.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { FIELD_PERMISSIONS } from "../shared/constants";
import { resetFieldOutboxStore } from "../shared/outbox";
import {
  FIELD_TASK_FILTER_DEFAULTS,
  FieldTasksView,
  buildTaskParams,
} from "../views/tasks-view";
import { FieldTaskDetailView } from "../views/task-detail-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
}

function apiError(status: number, code: string): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: `${code} (${status})`,
    details: null,
    request_id: "req-9",
  });
}

function listRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "task-1",
    project: "p-1",
    project_name: "Микрорайон Сомонӣ",
    wbs_node: null,
    wbs_node_code: "",
    location: null,
    location_label: "",
    title: "Девори блоки Б",
    status: "in_progress",
    priority: "high",
    planned_start_date: null,
    planned_end_date: "2026-08-01",
    progress_percent: "40.00",
    responsible_user: "u-1",
    responsible_user_name: "Аҳмад",
    archived_at: null,
    created_at: "2026-07-01T08:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    ...listRow(),
    description: "",
    actual_start_date: null,
    actual_end_date: null,
    estimated_hours: null,
    blocked_reason: "",
    cancel_reason: "",
    started_at: null,
    completed_at: null,
    completed_by: null,
    verified_at: null,
    verified_by: null,
    updated_at: "2026-08-01T08:00:00Z",
    checklist_items: [],
    task_assignees: [],
    predecessor_ids: [],
    allowed_transitions: [],
    ...overrides,
  };
}

beforeEach(() => {
  resetNavigation("/field/tasks");
  window.localStorage.clear();
  resetFieldOutboxStore();
  setOnline(true);
  auth.state = null;
});

// =============================================================================
// 1. Филтрҳо -> параметрҳои СЕРВЕР
// =============================================================================

describe("вазифаҳо · филтрҳо", () => {
  it("пешфарз «аз они ман» аст", () => {
    expect(FIELD_TASK_FILTER_DEFAULTS.mine).toBe(true);
    expect(buildTaskParams(FIELD_TASK_FILTER_DEFAULTS).assigned_to_me).toBe(true);
  });

  it("«имрӯз» ба ҳудуди санаи сервер табдил меёбад", () => {
    const params = buildTaskParams(
      { ...FIELD_TASK_FILTER_DEFAULTS, dueToday: true },
      { today: "2026-08-15" }
    );
    expect(params.planned_end_date__gte).toBe("2026-08-15");
    expect(params.planned_end_date__lte).toBe("2026-08-15");
  });

  it("«мӯҳлатгузашта» ҳудуди санаро бекор мекунад", () => {
    // Ду филтр маҷмӯаҳои ҶУДОанд — якҷоя ҳамеша рӯйхати холӣ медоданд.
    const params = buildTaskParams(
      { ...FIELD_TASK_FILTER_DEFAULTS, dueToday: true, overdue: true },
      { today: "2026-08-15" }
    );
    expect(params.overdue).toBe(true);
    expect(params.planned_end_date__gte).toBeUndefined();
  });

  it("филтри ХОМӮШ параметр намефиристад", () => {
    const params = buildTaskParams({
      mine: false,
      dueToday: false,
      overdue: false,
      status: "",
      priority: "",
    });
    expect(params.assigned_to_me).toBeUndefined();
    expect(params.overdue).toBeUndefined();
    expect(params.status).toBeUndefined();
  });
});

// =============================================================================
// 2. Рӯйхат
// =============================================================================

describe("вазифаҳо · рӯйхат", () => {
  function mountList(rows: Record<string, unknown>[] = [listRow()]) {
    const list = vi.fn(async () => ({
      count: rows.length,
      next: null,
      previous: null,
      results: rows,
    }));
    auth.state = makeAuthState({
      client: { construction: { tasks: { list } } } as unknown as ClientStub,
      permissions: [FIELD_PERMISSIONS.tasks],
    });
    return { ...renderWithLocale(<FieldTasksView />), list };
  }

  it("филтри «аз они ман» ба СЕРВЕР меравад", async () => {
    const { list } = mountList();
    await screen.findByTestId("field-task-card");
    const [params] = list.mock.calls[0] as unknown as [{ assigned_to_me?: boolean }];
    expect(params.assigned_to_me).toBe(true);
  });

  it("хомӯш кардани филтр дархости НАВ месозад", async () => {
    const user = userEvent.setup();
    const { list } = mountList();
    await screen.findByTestId("field-task-card");

    await user.click(screen.getByTestId("field-tasks-filter-mine"));
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(1));

    const last = list.mock.calls.at(-1) as unknown as [{ assigned_to_me?: boolean }];
    expect(last[0].assigned_to_me).toBeUndefined();
  });

  it("рӯйхати холии ФИЛТРшуда матни дигар медиҳад", async () => {
    const user = userEvent.setup();
    mountList([]);
    await screen.findByText(t("field.tasks.empty"));

    await user.click(screen.getByTestId("field-tasks-filter-overdue"));
    // «Чизе ёфт нашуд» ба корбар мегӯяд, ки филтрро тағйир диҳад — ҳол он ки
    // «вазифа таъин нашудааст» ӯро ба админ мефиристод.
    await screen.findByText(t("field.common.noResults"));
  });
});

// =============================================================================
// 3. МАТРИТСАИ ГУЗАРИШ — аз сервер
// =============================================================================

describe("детали вазифа · матритсаи гузариш", () => {
  function mountDetail(
    task: Record<string, unknown>,
    overrides: { transition?: ReturnType<typeof vi.fn> } = {}
  ) {
    const transition = overrides.transition ?? vi.fn(async () => detailRow());
    const client = {
      construction: {
        tasks: {
          get: vi.fn(async () => task),
          listComments: vi.fn(async () => ({
            count: 0,
            next: null,
            previous: null,
            results: [],
          })),
          transition,
          update: vi.fn(async () => task),
          addComment: vi.fn(async () => ({})),
          completeChecklistItem: vi.fn(async () => ({})),
          requestAttachmentUpload: vi.fn(),
          completeAttachment: vi.fn(),
        },
      },
    };
    auth.state = makeAuthState({
      client: client as unknown as ClientStub,
      permissions: [FIELD_PERMISSIONS.tasks],
    });
    return { ...renderWithLocale(<FieldTaskDetailView taskId="task-1" />), transition, client };
  }

  it("тугмаҳо АЙНАН аз `allowed_transitions` меоянд", async () => {
    // Рӯйхат қасдан ғайримуқаррарӣ аст: ҳеҷ матритсаи «оқилона»-и маҳаллӣ аз
    // `in_progress` маҳз ин ҷуфтро намедод. Агар тест сабз бошад, манбаъ
    // воқеан сервер аст.
    mountDetail(
      detailRow({
        status: "in_progress",
        allowed_transitions: [
          { to_status: "on_hold", requires_reason: true, required_permission: "", is_reopen: false },
          { to_status: "draft", requires_reason: false, required_permission: "", is_reopen: true },
        ],
      })
    );

    const buttons = await screen.findAllByTestId("field-task-transition");
    expect(buttons.map((button) => button.getAttribute("data-to-status"))).toEqual([
      "on_hold",
      "draft",
    ]);
  });

  it("рӯйхати ХОЛӢ маънои «амал нест»-ро дорад, ҳатто барои `in_progress`", async () => {
    mountDetail(detailRow({ status: "in_progress", allowed_transitions: [] }));
    expect(await screen.findByText(t("field.tasks.detail.actionsEmpty"))).toBeInTheDocument();
    expect(screen.queryAllByTestId("field-task-transition")).toHaveLength(0);
  });

  it("гузариши бе иҷозат нишон дода намешавад, вале сатри ХОЛӢ иҷозати озод аст", async () => {
    mountDetail(
      detailRow({
        allowed_transitions: [
          { to_status: "ready", requires_reason: false, required_permission: "", is_reopen: false },
          {
            to_status: "verified",
            requires_reason: false,
            required_permission: "construction.verify_task",
            is_reopen: false,
          },
        ],
      })
    );

    const buttons = await screen.findAllByTestId("field-task-transition");
    // `required_permission: ""` = «иҷозати махсус лозим нест», на «иҷозат нест».
    expect(buttons.map((button) => button.getAttribute("data-to-status"))).toEqual(["ready"]);
  });

  it("`requires_reason` майдони сабабро МАҶБУРӢ мекунад", async () => {
    const user = userEvent.setup();
    const { transition } = mountDetail(
      detailRow({
        allowed_transitions: [
          { to_status: "on_hold", requires_reason: true, required_permission: "", is_reopen: false },
        ],
      })
    );

    await user.click(await screen.findByTestId("field-task-transition"));
    expect(await screen.findByTestId("field-task-action-error")).toHaveTextContent(
      t("field.tasks.detail.reasonRequired")
    );
    expect(transition).not.toHaveBeenCalled();
  });

  it("дар САРЧАШМА ҳеҷ рӯйхати сахти гузариш нест", async () => {
    // Рафтор метавонад тасодуфан дуруст бошад — маҳз ин тест нусхаи маҳаллиро
    // манъ мекунад.
    const source = readFileSync(
      join(process.cwd(), "app", "features", "field", "views", "task-detail-view.tsx"),
      "utf8"
    );
    expect(source).toContain("allowed_transitions");

    // Ҳеҷ номи ҳолати домен ҳамчун сатри литералӣ дар код нест (шарҳҳо ва
    // калидҳои i18n ҳисоб намешаванд — онҳо аз қимат сохта мешаванд).
    const code = source
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("//") && !line.trimStart().startsWith("*"))
      .join("\n");
    for (const status of ["\"draft\"", "\"planned\"", "\"in_progress\"", "\"completed\"", "\"verified\"", "\"cancelled\""]) {
      expect(code).not.toContain(status);
    }
    // Ва ҳеҷ ҷадвали гузариш.
    expect(code).not.toMatch(/TRANSITIONS\s*[:=]/);
  });
});

// =============================================================================
// 4. Конфликт ва офлайн
// =============================================================================

describe("детали вазифа · навбат", () => {
  function mountDetail(options: { transition?: ReturnType<typeof vi.fn>; update?: ReturnType<typeof vi.fn> } = {}) {
    const task = detailRow({
      allowed_transitions: [
        { to_status: "ready", requires_reason: false, required_permission: "", is_reopen: false },
      ],
    });
    const client = {
      construction: {
        tasks: {
          get: vi.fn(async () => task),
          listComments: vi.fn(async () => ({
            count: 0,
            next: null,
            previous: null,
            results: [],
          })),
          transition: options.transition ?? vi.fn(async () => task),
          update: options.update ?? vi.fn(async () => task),
          addComment: vi.fn(async () => ({})),
          completeChecklistItem: vi.fn(async () => ({})),
          requestAttachmentUpload: vi.fn(),
          completeAttachment: vi.fn(),
        },
      },
    };
    auth.state = makeAuthState({
      client: client as unknown as ClientStub,
      permissions: [FIELD_PERMISSIONS.tasks],
    });
    return { ...renderWithLocale(<FieldTaskDetailView taskId="task-1" />), client };
  }

  it("409 диалоги конфликтро мекушояд ва ҳеҷ чиз бознавишта намешавад", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockRejectedValue(apiError(409, "stale_version"));
    mountDetail({ update });

    await screen.findByTestId("field-task-detail");
    await user.click(screen.getByTestId("field-task-progress-save"));

    expect(await screen.findByTestId("field-task-conflict")).toHaveTextContent(
      t("field.tasks.conflict.title")
    );
    // Такрори ХОМӮШ нест: дархост маҳз ЯК бор рафт.
    expect(update).toHaveBeenCalledTimes(1);
    // Ва матн ошкоро мегӯяд, ки ҳеҷ чиз бознавишта нашудааст.
    expect(screen.getByTestId("field-task-conflict")).toHaveTextContent(
      t("field.tasks.conflict.hint")
    );
  });

  it("дар ОФЛАЙН гузариши ҳолат ба навбат намеравад ва хатои фаҳмо медиҳад", async () => {
    const user = userEvent.setup();
    setOnline(false);
    const transition = vi.fn();
    mountDetail({ transition });

    await screen.findByTestId("field-task-detail");
    await user.click(screen.getByTestId("field-task-transition"));

    expect(await screen.findByTestId("field-task-action-error")).toHaveTextContent(
      t("field.common.outbox.blockedHint")
    );
    expect(transition).not.toHaveBeenCalled();
    // Навбат холӣ мемонад — «дар навбат»-и дурӯғ нест.
    expect(screen.queryByTestId("field-task-outbox")).toBeNull();
  });

  it("дар ОФЛАЙН эзоҳ ба навбат МЕАФТАД", async () => {
    const user = userEvent.setup();
    setOnline(false);
    mountDetail();

    await screen.findByTestId("field-task-detail");
    await user.type(screen.getByTestId("field-task-comment"), "Девор рехта шуд");
    await user.click(screen.getByTestId("field-task-comment-send"));

    expect(await screen.findByTestId("field-task-outbox-pending")).toHaveTextContent("1");
  });
});

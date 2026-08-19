// Занҷири «пешрафт -> тасдиқ» дар dashboard (jsdom).
//
// То ин кор `views_progress.approve/reject/reverse` ва
// `api-client/construction/progress.ts:{approve,reject,reverse}` дар тамоми
// `frontend/apps/**` НОЛ даъваткунанда доштанд: эълони фиристодашуда абадан
// дар `submitted` мемонд. Ин тестҳо маҳз ҳамон занҷирро аз тугма то методи
// api-client мебанданд.
//
// Mock дар САТҲИ api-client аст — саҳифа маҳз ҳамон методҳоеро даъват мекунад,
// ки дар браузер даъват мешаванд. Матни интизорӣ ҳамеша аз
// `translate(DEFAULT_LOCALE, key)` меояд: калиди хом ҳеҷ гоҳ ба экран
// намерасад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";
import type {
  Paginated,
  ProgressAllowedTransition,
  ProgressUpdate,
  ProgressUpdateReversal,
  Project,
  ProjectProgressReport,
} from "@buildhub/types";

/** Матни ВОҚЕИИ тарҷумашуда бо забони пешфарзи тест (`tg`). */
const tg = (key: string): string => translate(DEFAULT_LOCALE, key);

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  makeAuthState,
  makeProject,
  paginated,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { ProjectProgressView } from "../ProjectProgressView";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const APPROVE: ProgressAllowedTransition = {
  to_status: "approved",
  requires_reason: false,
  required_permission: "construction.approve",
};

const REJECT: ProgressAllowedTransition = {
  to_status: "rejected",
  requires_reason: true,
  // Сервер барои гузаришҳои бе иҷозати ИЛОВАГӢ `null` мефиристад —
  // `services_progress.transition_extra_permission`.
  required_permission: null as unknown as string,
};

const REVERSE: ProgressAllowedTransition = {
  to_status: "reversed",
  requires_reason: true,
  required_permission: "construction.approve",
};

/** Ҳадафи бе роҳ: матритсаи сервер онро медиҳад, вале endpoint нест. */
const BACK_TO_DRAFT: ProgressAllowedTransition = {
  to_status: "draft",
  requires_reason: false,
  required_permission: null as unknown as string,
};

function makeReport(): ProjectProgressReport {
  return {
    project_id: "p-1",
    as_of: "2026-08-03",
    method: "weighted",
    percent: "62.50",
    planned_progress: "70.00",
    actual_progress: "62.50",
    variance: "-7.50",
    schedule_delay_days: 5,
    forecast_completion: "2026-12-01",
    at_risk: false,
    is_stale: false,
    last_progress_at: "2026-08-01T10:00:00Z",
    planned_start: "2026-01-01",
    planned_end: "2026-11-01",
    nodes: [],
    buildings: [],
  };
}

function makeUpdate(overrides: Partial<ProgressUpdate> = {}): ProgressUpdate {
  return {
    id: "pu-1",
    project: "p-1",
    wbs_node: "n-2",
    wbs_node_code: "1.1",
    task_id: null,
    location: null,
    method: "percent",
    percent: "40.00",
    previous_percent: "35.00",
    delta_percent: "5.00",
    note: "",
    status: "submitted",
    reported_by: "u-1",
    reported_by_name: "Аҳмад",
    reported_at: "2026-08-01T10:00:00Z",
    approved_at: null,
    reversal_of: null,
    evidence_count: 1,
    allowed_transitions: [APPROVE, REJECT],
    archived_at: null,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

interface ProgressApi {
  list: ReturnType<typeof vi.fn>;
  submit: ReturnType<typeof vi.fn>;
  approve: ReturnType<typeof vi.fn>;
  reject: ReturnType<typeof vi.fn>;
  reverse: ReturnType<typeof vi.fn>;
}

function makeClient(update: ProgressUpdate) {
  const project = vi.fn<(id: string) => Promise<Project>>(() => Promise.resolve(makeProject()));
  const projectProgress = vi.fn<
    (id: string, params?: Record<string, unknown>) => Promise<ProjectProgressReport>
  >(() => Promise.resolve(makeReport()));

  const progress: ProgressApi = {
    list: vi.fn(() => Promise.resolve(paginated([update]))),
    submit: vi.fn(() => Promise.resolve(update)),
    approve: vi.fn(() => Promise.resolve({ ...update, status: "approved" })),
    reject: vi.fn(() => Promise.resolve({ ...update, status: "rejected" })),
    reverse: vi.fn(() =>
      Promise.resolve({
        original: { ...update, status: "reversed" },
        reversal: { ...update, id: "pu-2", reversal_of: update.id },
      } as ProgressUpdateReversal)
    ),
  };

  const client = {
    project,
    construction: { analytics: { projectProgress }, progress },
  };
  return { client: client as unknown as ClientStub, projectProgress, progress };
}

function grant(client: ClientStub, permissions: string[]): void {
  auth.state = makeAuthState({ permissions, client });
}

const FULL = ["construction.view", "construction.manage", "construction.approve"];

async function confirm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole("button", { name: tg("construction.common.confirm") }));
}

beforeEach(() => {
  resetNavigation("/construction/projects/p-1/progress");
  auth.state = null;
});

describe("ProjectProgressView — тугмаҳои гузариш", () => {
  it("тугмаҳоро аз `allowed_transitions`-и СЕРВЕР месозад", async () => {
    const { client } = makeClient(makeUpdate());
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    expect(await screen.findByTestId("construction-progress-transition-approved")).toBeTruthy();
    expect(screen.getByTestId("construction-progress-transition-rejected")).toBeTruthy();
    // Матн тарҷумашуда аст, на калиди хом.
    expect(screen.getByText(tg("construction.progress.action.approve"))).toBeTruthy();
  });

  it("барои ҳадафи БЕ роҳ (`draft`) тугма НАМЕСОЗАД", async () => {
    const { client } = makeClient(makeUpdate({ allowed_transitions: [APPROVE, BACK_TO_DRAFT] }));
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await screen.findByTestId("construction-progress-transition-approved");
    expect(screen.queryByTestId("construction-progress-transition-draft")).toBeNull();
  });

  it("тасдиқ бе `construction.approve` ХОМӮШ аст, вале ПИНҲОН не", async () => {
    const { client, progress } = makeClient(makeUpdate());
    grant(client, ["construction.view", "construction.manage"]);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    const button = await screen.findByTestId("construction-progress-transition-approved");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    // Рад ҳамон `construction.manage`-ро мехоҳад — он фаъол мемонад.
    expect(
      (screen.getByTestId("construction-progress-transition-rejected") as HTMLButtonElement).disabled
    ).toBe(false);
    expect(progress.approve).not.toHaveBeenCalled();
  });

  it("бе `construction.manage` рад низ ХОМӮШ аст (иҷозати `null`-и сервер)", async () => {
    const { client } = makeClient(makeUpdate());
    grant(client, ["construction.view"]);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    const button = await screen.findByTestId("construction-progress-transition-rejected");
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("ProjectProgressView — иҷрои гузариш", () => {
  it("тасдиқ `expected_version`-и ҷориро мефиристад ва ҷамъбастро нав мекунад", async () => {
    const user = userEvent.setup();
    const { client, projectProgress, progress } = makeClient(makeUpdate());
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await user.click(await screen.findByTestId("construction-progress-transition-approved"));
    await confirm(user);

    await waitFor(() => expect(progress.approve).toHaveBeenCalledTimes(1));
    expect(progress.approve.mock.calls[0]?.[0]).toBe("pu-1");
    expect(progress.approve.mock.calls[0]?.[1]).toMatchObject({ expected_version: 4 });
    expect(progress.approve.mock.calls[0]?.[2]).toBe(4);

    // Тасдиқ ҷамъбастро тағйир медиҳад — саҳифа онро аз нав мехонад.
    await waitFor(() => expect(projectProgress.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect(progress.list.mock.calls.length).toBeGreaterThan(1));
  });

  it("рад бе сабаб ФИРИСТОДА НАМЕШАВАД", async () => {
    const user = userEvent.setup();
    const { client, progress } = makeClient(makeUpdate());
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await user.click(await screen.findByTestId("construction-progress-transition-rejected"));
    const button = await screen.findByRole("button", { name: tg("construction.common.confirm") });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(tg("construction.validation.reasonRequired"))).toBeTruthy();
    expect(progress.reject).not.toHaveBeenCalled();
  });

  it("рад бо сабаб мегузарад ва сабабро мефиристад", async () => {
    const user = userEvent.setup();
    const { client, progress } = makeClient(makeUpdate());
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await user.click(await screen.findByTestId("construction-progress-transition-rejected"));
    await user.type(
      await screen.findByLabelText(new RegExp(tg("construction.progress.field.reason"))),
      "Ҳаҷм тасдиқ нашуд"
    );
    await confirm(user);

    await waitFor(() => expect(progress.reject).toHaveBeenCalledTimes(1));
    expect(progress.reject.mock.calls[0]?.[1]).toMatchObject({
      expected_version: 4,
      reason: "Ҳаҷм тасдиқ нашуд",
    });
  });

  it("бозгардонӣ методи `reverse`-ро даъват мекунад ва ду сатрро коркард мекунад", async () => {
    const user = userEvent.setup();
    const { client, progress } = makeClient(
      makeUpdate({ status: "approved", allowed_transitions: [REVERSE] })
    );
    grant(client, FULL);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await user.click(await screen.findByTestId("construction-progress-transition-reversed"));
    // Диалоги бозгардонӣ огоҳии ошкоро дорад.
    expect(screen.getByText(tg("construction.progress.reverseHint"))).toBeTruthy();
    await user.type(
      await screen.findByLabelText(new RegExp(tg("construction.progress.field.reason"))),
      "Ченкунӣ хато буд"
    );
    await confirm(user);

    await waitFor(() => expect(progress.reverse).toHaveBeenCalledTimes(1));
    expect(progress.reverse.mock.calls[0]?.[1]).toMatchObject({
      expected_version: 4,
      reason: "Ченкунӣ хато буд",
    });
    // Сатри нави сторно танҳо баъди хониши дубора намоён мешавад.
    await waitFor(() => expect(progress.list.mock.calls.length).toBeGreaterThan(1));
  });

  it("409 `stale_version` диалоги ихтилофро мекушояд, на паёми умумӣ", async () => {
    const user = userEvent.setup();
    const { client, progress } = makeClient(makeUpdate());
    grant(client, FULL);
    progress.approve.mockRejectedValueOnce(
      new ApiClientError(409, {
        code: "stale_version",
        message: "хом",
        details: null,
        request_id: "req-9",
      })
    );

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await user.click(await screen.findByTestId("construction-progress-transition-approved"));
    await confirm(user);

    // Диалоги ихтилоф маҳз бо тугмаи «нав кардан» фарқ мекунад — паёми
    // хатои умумӣ дар диалоги гузариш низ ҳаст.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: tg("construction.common.reload") })
      ).toBeTruthy()
    );
    expect(screen.getAllByText(tg("construction.errors.stale_version")).length).toBeGreaterThan(0);
  });
});

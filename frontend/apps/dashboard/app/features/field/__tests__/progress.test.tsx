// Тестҳои экрани «Пешрафт» (`/field/progress`).
//
// Чор даъво:
//
//   1. тугмаи «Тасдиқ» ба прораб НАМЕРАСАД, вале ин аз рӯйхати сахти код
//      намеояд — ҳамон гузариш барои корбари дорои `construction.approve`
//      ПАЙДО мешавад;
//   2. фоизи берун аз 0…100 дархостро УМУМАН намефиристад;
//   3. «фиристода шуд» танҳо баъди ҷавоби муваффақ пайдо мешавад, ва эълон +
//      супоридан ду дархости ҶУДОанд;
//   4. дар набудани пайваст ҳеҷ ваъда дода намешавад — тугма ғайрифаъол ва
//      сабаб ошкор аст.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { ProgressUpdate } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import { FieldProgressView, isValidPercent } from "../views/progress-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PROJECT_ID = "p-1";
const NODE_ID = "wbs-1";

function makeUpdate(overrides: Partial<ProgressUpdate> = {}): ProgressUpdate {
  return {
    id: "pu-1",
    project: PROJECT_ID,
    wbs_node: NODE_ID,
    wbs_node_code: "1.2.3",
    task_id: null,
    location: null,
    method: "percent",
    percent: "45.00",
    previous_percent: "30.00",
    delta_percent: "15.00",
    note: "",
    status: "submitted",
    reported_by: "u-1",
    reported_by_name: "Аҳмад",
    reported_at: "2026-08-14T10:00:00Z",
    approved_at: null,
    reversal_of: null,
    evidence_count: 0,
    allowed_transitions: [],
    archived_at: null,
    created_at: "2026-08-14T10:00:00Z",
    updated_at: "2026-08-14T10:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

interface MountOptions {
  updates?: readonly ProgressUpdate[];
  permissions?: readonly string[];
  online?: boolean;
  api?: Record<string, unknown>;
}

interface Harness {
  list: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  submit: ReturnType<typeof vi.fn>;
}

function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
}

function mount(options: MountOptions = {}): Harness {
  const {
    updates = [makeUpdate()],
    permissions = ["construction.view", "construction.manage"],
    online = true,
  } = options;

  setOnline(online);

  const harness: Harness = {
    list: vi.fn(() => Promise.resolve(paginated([...updates]))),
    create: vi.fn(() => Promise.resolve(makeUpdate({ status: "draft" }))),
    submit: vi.fn(() => Promise.resolve(makeUpdate())),
  };

  const client = {
    projects: () => Promise.resolve(paginated([{ id: PROJECT_ID, name: "Tower A", code: "TWR" }])),
    construction: {
      progress: { ...harness, ...(options.api ?? {}) },
      progressEvidence: { requestUpload: vi.fn(), complete: vi.fn() },
      wbs: {
        list: vi.fn(() =>
          Promise.resolve(paginated([{ id: NODE_ID, code: "1.2.3", name: "Девори берунӣ" }]))
        ),
      },
    },
  };

  auth.state = {
    ...makeAuthState({ permissions, client: client as never }),
    me: { user: { id: "u-1" }, companies: [] } as unknown as AuthState["me"],
  };

  renderWithLocale(<FieldProgressView />);
  return harness;
}

async function chooseProject(): Promise<void> {
  const select = await screen.findByLabelText(/^Лоиҳа/, { selector: "select" });
  fireEvent.change(select, { target: { value: PROJECT_ID } });
}

beforeEach(() => {
  setOnline(true);
  resetNavigation("/field/progress");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Санҷиши фоиз — функсияи СОФ
// =============================================================================

describe("пешрафт · фоиз", () => {
  it("танҳо рақами 0…100-ро қабул мекунад", () => {
    expect(isValidPercent("0")).toBe(true);
    expect(isValidPercent("100")).toBe(true);
    expect(isValidPercent("45.5")).toBe(true);
    expect(isValidPercent("")).toBe(false);
    expect(isValidPercent("  ")).toBe(false);
    expect(isValidPercent("-1")).toBe(false);
    expect(isValidPercent("101")).toBe(false);
    expect(isValidPercent("панҷоҳ")).toBe(false);
  });

  it("фоизи нодуруст дархостро УМУМАН намефиристад", async () => {
    const api = mount();
    await chooseProject();

    fireEvent.change(await screen.findByLabelText(/^Гиреҳи WBS/, { selector: "select" }), {
      target: { value: NODE_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Фоизи иҷро/), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.progress.create") }));

    expect(await screen.findByText(t("field.progress.percentRange"))).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("гиреҳи WBS ҲАТМист ва набудани он низ дархост намесозад", async () => {
    const api = mount();
    await chooseProject();

    fireEvent.change(await screen.findByLabelText(/^Фоизи иҷро/), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.progress.create") }));

    expect(await screen.findByText(t("field.progress.wbsNodeRequired"))).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });
});

// =============================================================================
// 2. Иҷозати тасдиқ
// =============================================================================

describe("пешрафт · иҷозати тасдиқ", () => {
  it("прораб тугмаи «Тасдиқ» НАМЕБИНАД", async () => {
    mount({
      permissions: ["construction.view", "construction.manage"],
      updates: [
        makeUpdate({
          status: "submitted",
          allowed_transitions: [
            {
              to_status: "approved",
              requires_reason: false,
              required_permission: "construction.approve",
            },
          ],
        }),
      ],
    });
    await chooseProject();

    // Ҳолат намоён аст — прораб бояд бидонад, ки кораш рафт…
    expect(await screen.findByText(t("field.progress.awaitingApproval"))).toBeInTheDocument();
    // …вале тугмаи мурда вуҷуд надорад.
    expect(
      screen.queryByRole("button", { name: t("field.progress.action.approved") })
    ).not.toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(t("field.reporting.noActions"))).length).toBeGreaterThan(0);
  });

  it("бо иҷозати `construction.approve` ҲАМОН тугма ПАЙДО мешавад", async () => {
    // *** ЧАРО ИН ТЕСТИ ҶУФТ ЛОЗИМ АСТ ***
    // Бе он тести боло бо рӯйхати сахти «прораб инро наметавонад» низ сабз
    // мемонд. Ҷуфт исбот мекунад, ки қарор аз `required_permission`-и СЕРВЕР ва
    // сессия сохта мешавад, на аз мантиқи дохилӣ.
    mount({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      updates: [
        makeUpdate({
          status: "submitted",
          allowed_transitions: [
            {
              to_status: "approved",
              requires_reason: false,
              required_permission: "construction.approve",
            },
          ],
        }),
      ],
    });
    await chooseProject();

    expect(
      await screen.findByRole("button", { name: t("field.progress.action.approved") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// 3. Эълон ва супоридан
// =============================================================================

describe("пешрафт · эълони нав", () => {
  it("аввал месозад, баъд месупорад — ва «фиристода шуд» баъди ҳарду", async () => {
    const api = mount({ updates: [] });
    await chooseProject();

    fireEvent.change(await screen.findByLabelText(/^Гиреҳи WBS/, { selector: "select" }), {
      target: { value: NODE_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Фоизи иҷро/), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.progress.create") }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0]?.[0]).toMatchObject({
      wbs_node: NODE_ID,
      percent: "45",
      method: "percent",
    });

    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(1));
    // `expected_version` дар зинаи супоридан ҲАТМист.
    expect(api.submit.mock.calls[0]?.[1]).toBe(3);

    expect(await screen.findByText(t("field.reporting.sent"))).toBeInTheDocument();
  });

  it("то ҷавоби сервер «фиристода шуд» НАВИШТА НАМЕШАВАД", async () => {
    const create = vi.fn(() => new Promise<ProgressUpdate>(() => undefined));
    mount({ updates: [], api: { create } });
    await chooseProject();

    fireEvent.change(await screen.findByLabelText(/^Гиреҳи WBS/, { selector: "select" }), {
      target: { value: NODE_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Фоизи иҷро/), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.progress.create") }));

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(screen.queryByText(t("field.reporting.sent"))).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("field.reporting.sending") })).toBeDisabled();
  });
});

// =============================================================================
// 4. Офлайн — ҳеҷ ваъдаи дурӯғ
// =============================================================================

describe("пешрафт · офлайн", () => {
  it("бе пайваст тугма ғайрифаъол аст ва ҳеҷ «фиристода шуд» нест", async () => {
    mount({ online: false, updates: [] });
    await chooseProject();

    const button = await screen.findByRole("button", { name: t("field.progress.create") });
    expect(button).toBeDisabled();
    expect(screen.getAllByText(t("field.reporting.offlineAction")).length).toBeGreaterThan(0);
    expect(screen.queryByText(t("field.reporting.sent"))).not.toBeInTheDocument();
  });

  it("баъди бозгашти шабака тугма ФАЪОЛ мешавад", async () => {
    mount({ online: false, updates: [] });
    await chooseProject();
    expect(await screen.findByRole("button", { name: t("field.progress.create") })).toBeDisabled();

    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("field.progress.create") })).toBeEnabled()
    );
  });
});

// Тестҳои `app/components/unit/ActionsPanel.tsx`.
//
// ФАРЗИЯИ АСОСӢ: панел ҲЕҶ рӯйхати сахткодшуда надорад — ҳам тугмаҳо ва ҳам
// гузаришҳои ҳолат аз ҷавоби `GET /units/{id}/allowed-actions/` меоянд. Барои
// исботи ин ду payload-и ГУНОГУН дода мешавад ва натиҷаи гуногун интизор аст.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { AllowedActions, Unit } from "@buildhub/types";
import { renderWithLocale } from "../../__tests__/_harness/render";
import { resetNavigation } from "../../__tests__/_harness/nextNavigation";
import {
  makeAllowedActions,
  makeAuthState,
  makeTransition,
  makeUnit,
  type ClientStub,
} from "../../__tests__/_harness/stubs";
import { ActionsPanel } from "../ActionsPanel";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const UNIT: Unit = makeUnit({ id: "u-1", row_version: 7, status: "available" });

function renderPanel(allowed: AllowedActions, client: ClientStub = {}) {
  const onRefetch = vi.fn();
  auth.state = makeAuthState({ client });
  const view = renderWithLocale(
    <ActionsPanel unit={UNIT} allowed={allowed} onRefetch={onRefetch} />
  );
  return { onRefetch, view };
}

describe("ActionsPanel — buttons come from the allowed-actions payload", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("renders exactly the actions the backend allows", () => {
    renderPanel(
      makeAllowedActions({
        actions: ["view", "update", "change_price", "reserve", "block", "archive"],
        allowed_status_transitions: [
          makeTransition("reserved"),
          makeTransition("blocked", true),
        ],
      })
    );

    expect(screen.getByRole("button", { name: "Таҳрир" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Тағйири нарх" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Тағйири ҳолат" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Захира кардан" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Бастан" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ба бойгонӣ" })).toBeInTheDocument();

    // Он чи backend НАДОД, набояд пайдо шавад.
    expect(screen.queryByRole("button", { name: "Барқарор кардан" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Бекор кардани фурӯш" })).toBeNull();
  });

  it("renders a completely different set for a different payload", () => {
    renderPanel(
      makeAllowedActions({
        status: "sold",
        actions: ["view", "restore", "reverse_sale"],
        allowed_status_transitions: [],
      })
    );

    expect(screen.getByRole("button", { name: "Барқарор кардан" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Бекор кардани фурӯш" })).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Ба бойгонӣ" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Таҳрир" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Тағйири нарх" })).toBeNull();
    // Гузариш нест -> тугмаи «Тағйири ҳолат» ҳам нест.
    expect(screen.queryByRole("button", { name: "Тағйири ҳолат" })).toBeNull();
  });

  it("says that nothing is available when the payload only allows viewing", () => {
    renderPanel(makeAllowedActions({ actions: ["view"], allowed_status_transitions: [] }));

    expect(screen.getByText("Ягон амал дастрас нест")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("offers only the target statuses listed in allowed_status_transitions", async () => {
    const user = userEvent.setup();
    renderPanel(
      makeAllowedActions({
        actions: ["view"],
        allowed_status_transitions: [makeTransition("reserved"), makeTransition("blocked", true)],
      })
    );

    await user.click(screen.getByRole("button", { name: "Тағйири ҳолат" }));

    const select = screen.getByLabelText("Ҳолати нав");
    const labels = within(select).getAllByRole("option").map((option) => option.textContent);
    expect(labels).toEqual(["Захира", "Баста"]);
    // «Дастрас» ҳолати эътибории домен аст, вале backend онро надод.
    expect(labels).not.toContain("Дастрас");
  });
});

describe("ActionsPanel — status change dialog", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
  });

  afterEach(() => {
    auth.state = null;
  });

  const ALLOWED = makeAllowedActions({
    actions: ["view"],
    allowed_status_transitions: [makeTransition("reserved"), makeTransition("blocked", true)],
  });

  async function openDialog(client: ClientStub) {
    const user = userEvent.setup();
    const { onRefetch } = renderPanel(ALLOWED, client);
    await user.click(screen.getByRole("button", { name: "Тағйири ҳолат" }));
    return { user, onRefetch, dialog: screen.getByRole("dialog") };
  }

  it("submits without a reason when the transition does not require one", async () => {
    const changeUnitStatus = vi.fn(() => Promise.resolve(UNIT));
    const { user, onRefetch } = await openDialog({ changeUnitStatus });

    // Гузариши аввал (reserved) пешакӣ интихоб шудааст ва сабаб талаб намекунад.
    expect(screen.getByLabelText("Сабаб")).not.toBeRequired();

    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    await waitFor(() => expect(changeUnitStatus).toHaveBeenCalledTimes(1));
    expect(changeUnitStatus).toHaveBeenCalledWith("u-1", "reserved", 7, "");
    await waitFor(() => expect(onRefetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("marks the reason as required when requires_reason is true", async () => {
    const { user } = await openDialog({ changeUnitStatus: vi.fn(() => Promise.resolve(UNIT)) });

    await user.selectOptions(screen.getByLabelText("Ҳолати нав"), "blocked");

    const reason = screen.getByLabelText("Сабаб *");
    expect(reason).toBeRequired();
    expect(screen.getByText("Барои ин амал сабаб ҳатмист.")).toBeInTheDocument();
  });

  it("blocks the submit while the required reason is empty", async () => {
    const changeUnitStatus = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await openDialog({ changeUnitStatus });

    await user.selectOptions(screen.getByLabelText("Ҳолати нав"), "blocked");
    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    expect(changeUnitStatus).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("rejects a whitespace-only reason with a localized message", async () => {
    const changeUnitStatus = vi.fn(() => Promise.resolve(UNIT));
    const { user, dialog } = await openDialog({ changeUnitStatus });

    await user.selectOptions(screen.getByLabelText("Ҳолати нав"), "blocked");
    await user.type(screen.getByLabelText("Сабаб *"), "   ");
    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    const errorBox = dialog.querySelector(".error");
    expect(errorBox).not.toBeNull();
    expect(errorBox).toHaveTextContent("Барои ин амал сабаб ҳатмист.");
    expect(changeUnitStatus).not.toHaveBeenCalled();
  });

  it("submits once a reason is typed and trims it", async () => {
    const changeUnitStatus = vi.fn(() => Promise.resolve(UNIT));
    const { user, onRefetch } = await openDialog({ changeUnitStatus });

    await user.selectOptions(screen.getByLabelText("Ҳолати нав"), "blocked");
    await user.type(screen.getByLabelText("Сабаб *"), "  Қарори раёсат  ");
    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    await waitFor(() => expect(changeUnitStatus).toHaveBeenCalledTimes(1));
    expect(changeUnitStatus).toHaveBeenCalledWith("u-1", "blocked", 7, "Қарори раёсат");
    await waitFor(() => expect(onRefetch).toHaveBeenCalledTimes(1));
  });

  it("surfaces a localized conflict message on a 409 stale_version and refetches", async () => {
    const changeUnitStatus = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "Expected version 7, current is 9.",
          details: null,
          request_id: "req-9",
        })
      )
    );
    const { user, onRefetch, dialog } = await openDialog({ changeUnitStatus });

    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    await waitFor(() =>
      expect(dialog.querySelector(".error")).toHaveTextContent(
        "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед."
      )
    );
    // Матни хоми backend набояд ба корбар нишон дода шавад.
    expect(dialog.querySelector(".error")).not.toHaveTextContent("Expected version 7");
    // 409 -> маълумот аз нав гирифта мешавад, вале диалог кушода мемонад.
    expect(onRefetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("keeps the dialog open and does not refetch on a plain validation error", async () => {
    const changeUnitStatus = vi.fn(() =>
      Promise.reject(
        new ApiClientError(400, {
          code: "invalid_status_transition",
          message: "not allowed",
          details: null,
          request_id: "req-3",
        })
      )
    );
    const { user, onRefetch, dialog } = await openDialog({ changeUnitStatus });

    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));

    await waitFor(() =>
      expect(dialog.querySelector(".error")).toHaveTextContent(
        "Ин тағйири ҳолат иҷозат дода намешавад."
      )
    );
    expect(onRefetch).not.toHaveBeenCalled();
  });
});

describe("ActionsPanel — reverse sale is a separate action", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("always requires a reason and calls the dedicated endpoint", async () => {
    const user = userEvent.setup();
    const reverseUnitSale = vi.fn(() => Promise.resolve(UNIT));
    const { onRefetch } = renderPanel(
      makeAllowedActions({
        status: "sold",
        actions: ["view", "reverse_sale"],
        allowed_status_transitions: [],
      }),
      { reverseUnitSale }
    );

    await user.click(screen.getByRole("button", { name: "Бекор кардани фурӯш" }));
    const dialog = screen.getByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Тасдиқ" }));
    expect(reverseUnitSale).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Сабаб *"), "Хатои бақайдгирӣ");
    await user.click(within(dialog).getByRole("button", { name: "Тасдиқ" }));

    await waitFor(() => expect(reverseUnitSale).toHaveBeenCalledTimes(1));
    expect(reverseUnitSale).toHaveBeenCalledWith(
      "u-1",
      {
        reason: "Хатои бақайдгирӣ",
        contract_id: undefined,
        cancellation_reference: undefined,
        approved_by: undefined,
      },
      7
    );
    await waitFor(() => expect(onRefetch).toHaveBeenCalledTimes(1));
  });
});

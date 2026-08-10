// Тестҳои `/finance/commitments`: реестри ledger, манбаъҳо, маблағи кушода ва
// озодкунӣ аз рӯи status + permission.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  makeCommitment,
  makeFinanceClient,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/payables/__tests__/_support";
import CommitmentsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const LIST = "/finance/commitments/";
const RELEASE = "/finance/commitments/com-1/release/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [LIST]: () => paginated([makeCommitment()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/commitments");
  auth.state = null;
});

describe("реестри ӯҳдадорӣ", () => {
  it("манбаъ, маблағи ҷорӣ, озодшуда ва кушода аз сервер render мешаванд", async () => {
    setup({});
    renderWithLocale(<CommitmentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    // Ном ҳам дар нишонаи сатр, ҳам дар филтри `<option>` меояд.
    expect(screen.getAllByText(t("finance.commitmentSource.contract")).length).toBe(2);
    expect(screen.getByText("132000.00 TJS")).toBeInTheDocument();
    expect(screen.getByText("34000.00")).toBeInTheDocument();
    expect(screen.getByText("98000.00")).toBeInTheDocument();
    expect(
      screen.getAllByText(t("finance.commitmentStatus.partially_released")).length
    ).toBe(2);
  });

  it("сатр танҳо аз манбаи худ месабзад — тугмаи «Сохтан» вуҷуд надорад", async () => {
    setup({ permissions: ["finance.view", "finance.manage_contract"] });
    renderWithLocale(<CommitmentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    expect(screen.queryByRole("button", { name: t("finance.common.action.create") })).toBeNull();
    expect(screen.getByText(t("finance.commitments.readOnlyHint"))).toBeInTheDocument();
  });

  it("ҳолати холӣ сабабро мефаҳмонад", async () => {
    setup({ handlers: { [LIST]: () => paginated([]) } });
    renderWithLocale(<CommitmentsPage />);

    expect(
      await screen.findByText(t("finance.commitments.emptyTitle"))
    ).toBeInTheDocument();
    expect(screen.getByText(t("finance.commitments.emptyHint"))).toBeInTheDocument();
  });
});

describe("озодкунӣ аз рӯи status + permission", () => {
  it("бе `manage_contract` тугмаи озодкунӣ нест", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<CommitmentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    expect(screen.queryByRole("button", { name: t("finance.common.action.release") })).toBeNull();
  });

  it("ӯҳдадории пурра озодшуда тугма надорад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_contract"],
      handlers: {
        [LIST]: () =>
          paginated([makeCommitment({ status: "released", open_amount: "0.00" })]),
      },
    });
    renderWithLocale(<CommitmentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    expect(screen.queryByRole("button", { name: t("finance.common.action.release") })).toBeNull();
  });

  it("маблағ ва `expected_version` ба сервер мераванд ва сатр нав мешавад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.manage_contract"],
      handlers: {
        [RELEASE]: () =>
          makeCommitment({
            released_amount: "44000.00",
            open_amount: "88000.00",
            row_version: 4,
          }),
      },
    });
    renderWithLocale(<CommitmentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.release") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.commitments.releaseAmount"))),
      "10000.00"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(RELEASE)?.body).toMatchObject({
        amount: "10000.00",
        expected_version: 3,
      });
    });
    expect(await screen.findByText("88000.00")).toBeInTheDocument();
  });

  it("хатои 422 `commitment_invalid` graceful нишон дода мешавад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_contract"],
      handlers: {
        [RELEASE]: () => {
          throw apiError(422, "commitment_invalid");
        },
      },
    });
    renderWithLocale(<CommitmentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.commitments.title") });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.release") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.commitments.releaseAmount"))),
      "999999.00"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    expect(await screen.findByText(t("finance.errors.commitment_invalid"))).toBeInTheDocument();
  });
});

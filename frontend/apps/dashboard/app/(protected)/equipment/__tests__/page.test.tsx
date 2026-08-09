// Тестҳои саҳифаи `/equipment` (рӯйхати парк).
//
// ЧОР САМТ: дастрасӣ (бе `warehouse.view` — ҳеҷ дархост), рӯйхат бо роҳи
// ВОҚЕИИ backend, филтрҳо бо номҳои ВОҚЕӢ, тугмаи сохтан аз рӯи иҷозат.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ANALYTICS_PATH,
  CATEGORIES_PATH,
  ITEMS_PATH,
  makeCategory,
  makeEquipment,
  makeEquipmentAnalytics,
  makeEquipmentClient,
  paginated,
  type RouteHandler,
  type TestEquipmentHttp,
} from "../../../features/equipment/__tests__/_support";
import EquipmentListPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestEquipmentHttp {
  const handlers: Record<string, RouteHandler> = {
    [ITEMS_PATH]: () => paginated([makeEquipment()]),
    [CATEGORIES_PATH]: () => paginated([makeCategory()]),
    // Ҷамъбасти парк аз endpoint-и analytics меояд (Phase 6.9).
    [ANALYTICS_PATH]: () => makeEquipmentAnalytics(),
    ...options.handlers,
  };
  const { client, http } = makeEquipmentClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/equipment");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `warehouse.view` ҳолати «дастрасӣ нест» медиҳад ва дархост НАМЕФИРИСТАД", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<EquipmentListPage />);

    expect(await screen.findByText(t("equipment.common.forbiddenTitle"))).toBeInTheDocument();
    // Рамзи иҷозати норасида ошкоро гуфта мешавад.
    expect(screen.getByText("warehouse.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("рӯйхат ва ҳолатҳо", () => {
  it("ҷадвалро бо роҳи ВОҚЕИИ backend (`/equipment/equipment/`) меорад", async () => {
    const http = setup({});
    renderWithLocale(<EquipmentListPage />);

    expect(await screen.findByText("EXC-01")).toBeInTheDocument();
    const request = http.lastPaged(ITEMS_PATH);
    expect(request?.method).toBe("getList");
    expect(request?.params).toMatchObject({ page: 1, page_size: 25, ordering: "code" });
    // Филтри холӣ НАБОЯД равад.
    expect(request?.params?.status).toBeUndefined();
    expect(request?.params?.category).toBeUndefined();
  });

  it("рӯйхати холӣ бе филтр «ҳоло таҷҳизот нест» мегӯяд", async () => {
    setup({ handlers: { [ITEMS_PATH]: () => paginated([]) } });
    renderWithLocale(<EquipmentListPage />);

    expect(await screen.findByText(t("equipment.items.emptyTitle"))).toBeInTheDocument();
  });

  it("хатои сервер бо `request_id` ва тугмаи такрор нишон дода мешавад", async () => {
    setup({
      handlers: {
        [ITEMS_PATH]: () => {
          throw new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-eq-1",
          });
        },
      },
    });
    renderWithLocale(<EquipmentListPage />);

    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(screen.getByText("req-eq-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("equipment.common.retry") })
    ).toBeInTheDocument();
  });
});

describe("филтрҳо", () => {
  it("филтри ҳолат ба URL меафтад ва бо номи `status` ба API мерасад", async () => {
    const http = setup({});
    renderWithLocale(<EquipmentListPage />);
    await screen.findByText("EXC-01");

    const select = screen.getByLabelText(t("equipment.items.field.status"));
    await userEvent.selectOptions(select, "maintenance");

    await waitFor(() => {
      expect(currentUrl()).toContain("status=maintenance");
    });
    await waitFor(() => {
      expect(http.lastPaged(ITEMS_PATH)?.params?.status).toBe("maintenance");
    });
  });

  it("ҳангоми филтри фаъол ва натиҷаи холӣ матни «натиҷа нест» медиҳад", async () => {
    setup({
      handlers: {
        [ITEMS_PATH]: (request) =>
          request.params?.status === "retired"
            ? paginated([])
            : paginated([makeEquipment()]),
      },
    });
    renderWithLocale(<EquipmentListPage />);
    await screen.findByText("EXC-01");

    await userEvent.selectOptions(
      screen.getByLabelText(t("equipment.items.field.status")),
      "retired"
    );

    expect(await screen.findByText(t("equipment.common.noResults"))).toBeInTheDocument();
  });
});

describe("иҷозати сохтан", () => {
  it("бе `warehouse.manage` истиноди «Таҷҳизоти нав» нест", async () => {
    setup({ permissions: ["warehouse.view"] });
    renderWithLocale(<EquipmentListPage />);
    await screen.findByText("EXC-01");

    expect(
      screen.queryByRole("link", { name: t("equipment.items.createTitle") })
    ).toBeNull();
  });

  it("бо `warehouse.manage` истиноди сохтан пайдо мешавад", async () => {
    setup({ permissions: ["warehouse.view", "warehouse.manage"] });
    renderWithLocale(<EquipmentListPage />);
    await screen.findByText("EXC-01");

    const link = screen.getByRole("link", { name: t("equipment.items.createTitle") });
    expect(link).toHaveAttribute("href", "/equipment/new");
  });
});

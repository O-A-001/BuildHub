// Тестҳои саҳифаи `/procurement/suppliers`: дастрасӣ, роҳи дурусти backend,
// филтрҳо дар URL ва иҷозати тугмаи сохтан.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeProcurementClient,
  makeSupplier,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import SuppliersPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const SUPPLIERS = "/procurement/suppliers/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [SUPPLIERS]: () => paginated([makeSupplier()]),
    ...options.handlers,
  };
  const { client, http } = makeProcurementClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["procurement.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/suppliers");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `procurement.view` ҳолати «дастрасӣ нест» медиҳад ва дархост намефиристад", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<SuppliersPage />);

    expect(await screen.findByText(t("procurement.common.forbiddenTitle"))).toBeInTheDocument();
    expect(screen.getByText("procurement.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("рӯйхат ва ҳолатҳо", () => {
  it("ҷадвалро бо роҳи дурусти backend меорад ва филтри холӣ намефиристад", async () => {
    const http = setup({});
    renderWithLocale(<SuppliersPage />);

    expect(await screen.findByText("SUP-001")).toBeInTheDocument();
    const request = http.last(SUPPLIERS);
    expect(request?.method).toBe("getList");
    expect(request?.params).toMatchObject({ page: 1, page_size: 25 });
    expect(request?.params?.status).toBeUndefined();
    expect(request?.params?.risk_status).toBeUndefined();
  });

  it("рӯйхати холӣ бе филтр матни «ҳанӯз нест»-ро медиҳад", async () => {
    setup({ handlers: { [SUPPLIERS]: () => paginated([]) } });
    renderWithLocale(<SuppliersPage />);

    expect(await screen.findByText(t("procurement.suppliers.emptyTitle"))).toBeInTheDocument();
  });

  it("хатои сервер бо `request_id` ва тугмаи такрор нишон дода мешавад", async () => {
    setup({
      handlers: {
        [SUPPLIERS]: () => {
          throw new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-77",
          });
        },
      },
    });
    renderWithLocale(<SuppliersPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("req-77")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("procurement.common.retry") })
    ).toBeInTheDocument();
  });
});

describe("филтрҳо", () => {
  it("филтри ҳолат ба URL меафтад ва бо номи `status` ба API мерасад", async () => {
    const http = setup({});
    renderWithLocale(<SuppliersPage />);
    await screen.findByText("SUP-001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("procurement.suppliers.field.status")),
      "approved"
    );

    await waitFor(() => {
      expect(currentUrl()).toContain("status=approved");
    });
    await waitFor(() => {
      expect(http.last(SUPPLIERS)?.params?.status).toBe("approved");
    });
  });

  it("филтри хатар маҳз `risk_status` меравад", async () => {
    const http = setup({});
    renderWithLocale(<SuppliersPage />);
    await screen.findByText("SUP-001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("procurement.suppliers.field.riskStatus")),
      "high"
    );

    await waitFor(() => {
      const params = http.last(SUPPLIERS)?.params ?? {};
      expect(params.risk_status).toBe("high");
      expect(params).not.toHaveProperty("risk");
    });
  });

  it("бо филтри фаъол ва натиҷаи холӣ матни «натиҷа нест» меояд", async () => {
    let first = true;
    setup({
      handlers: {
        [SUPPLIERS]: () => {
          if (first) {
            first = false;
            return paginated([makeSupplier()]);
          }
          return paginated([]);
        },
      },
    });
    renderWithLocale(<SuppliersPage />);
    await screen.findByText("SUP-001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("procurement.suppliers.field.status")),
      "blocked"
    );

    expect(await screen.findByText(t("procurement.common.noResults"))).toBeInTheDocument();
  });
});

describe("иҷозати сохтан", () => {
  it("бе `procurement.manage` истиноди «Таъминкунандаи нав» нест", async () => {
    setup({ permissions: ["procurement.view"] });
    renderWithLocale(<SuppliersPage />);
    await screen.findByText("SUP-001");

    expect(
      screen.queryByRole("link", { name: t("procurement.suppliers.createTitle") })
    ).toBeNull();
  });

  it("бо `procurement.manage` истинод пайдо мешавад", async () => {
    setup({ permissions: ["procurement.view", "procurement.manage"] });
    renderWithLocale(<SuppliersPage />);
    await screen.findByText("SUP-001");

    const link = screen.getByRole("link", { name: t("procurement.suppliers.createTitle") });
    expect(link).toHaveAttribute("href", "/procurement/suppliers/new");
  });
});

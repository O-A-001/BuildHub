// Тестҳои саҳифаи `/construction/documents`.
//
// ЧОР САМТ:
//   1. ДАСТРАСӢ — бе `construction.view` саҳифа ҳолати фаҳмо медиҳад ва ЯГОН
//      дархост намефиристад;
//   2. ФИЛТРҲО — ҳар филтр ба URL меафтад ва бо номи ДУРУСТи backend ба API
//      мерасад (`doc_type`, на `type`);
//   3. ҲОЛАТҲО — боркунӣ, холӣ, «натиҷа нест» ва хато ҳар кадом матни ХУДРО
//      доранд;
//   4. ИҶОЗАТ — тугмаи «Ҳуҷҷати нав» танҳо бо `construction.manage`.
//
// Дарзи иваз танҳо ШАБАКА аст (`ConstructionHttp`): худи `createConstructionApi`
// коди маҳсулот аст, бинобар ин роҳ (`/construction/documents/`) низ санҷида
// мешавад.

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
  makeConstructionClient,
  makeDocumentListItem,
  makeProject,
  paginated,
  type RouteHandler,
  type TestConstructionHttp,
} from "../../../../features/construction/docs/__tests__/_support";
import DocumentsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const DOCUMENTS = "/construction/documents/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestConstructionHttp {
  const handlers: Record<string, RouteHandler> = {
    [DOCUMENTS]: () => paginated([makeDocumentListItem()]),
    ...options.handlers,
  };
  const { client, http } = makeConstructionClient(handlers, [makeProject()]);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["construction.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/construction/documents");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `construction.view` ҳолати «дастрасӣ нест» медиҳад ва дархост НАМЕФИРИСТАД", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<DocumentsPage />);

    expect(await screen.findByText(t("construction.common.forbiddenTitle"))).toBeInTheDocument();
    // Коди иҷозати норасида ошкоро гуфта мешавад — «дастрасӣ нест»-и хушк ба
    // корбар намегӯяд, ки аз маъмур чиро пурсад.
    expect(screen.getByText("construction.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("рӯйхат ва ҳолатҳо", () => {
  it("ҷадвалро бо роҳи ДУРУСТи backend меорад", async () => {
    const http = setup({});
    renderWithLocale(<DocumentsPage />);

    expect(await screen.findByText("AR-001")).toBeInTheDocument();
    const request = http.last(DOCUMENTS);
    expect(request?.method).toBe("getList");
    expect(request?.params).toMatchObject({ page: 1, page_size: 25, ordering: "document_number" });
    // Филтри холӣ НАБОЯД равад.
    expect(request?.params?.status).toBeUndefined();
    expect(request?.params?.include_archived).toBeUndefined();
  });

  it("рӯйхати холӣ бе филтр «ҳанӯз чизе нест» мегӯяд", async () => {
    setup({ handlers: { [DOCUMENTS]: () => paginated([]) } });
    renderWithLocale(<DocumentsPage />);

    expect(await screen.findByText(t("construction.common.emptyTitle"))).toBeInTheDocument();
  });

  it("хатои сервер бо `request_id` ва тугмаи такрор нишон дода мешавад", async () => {
    setup({
      handlers: {
        [DOCUMENTS]: () => {
          throw new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-42",
          });
        },
      },
    });
    renderWithLocale(<DocumentsPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("req-42")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("construction.common.retry") })).toBeInTheDocument();
  });
});

describe("филтрҳо", () => {
  it("филтри ҳолат ба URL меафтад ва бо номи `status` ба API мерасад", async () => {
    const http = setup({});
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    const select = screen.getByLabelText(t("construction.documents.filter.status"));
    await userEvent.selectOptions(select, "issued");

    await waitFor(() => {
      expect(currentUrl()).toContain("status=issued");
    });
    await waitFor(() => {
      expect(http.last(DOCUMENTS)?.params?.status).toBe("issued");
    });
  });

  it("филтри «навъи ҳуҷҷат» маҳз `doc_type` меравад, на `type`", async () => {
    const http = setup({});
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("construction.documents.filter.docType")),
      "specification"
    );

    await waitFor(() => {
      const params = http.last(DOCUMENTS)?.params ?? {};
      expect(params.doc_type).toBe("specification");
      expect(params).not.toHaveProperty("type");
    });
  });

  it("«бойгонишударо ҳам нишон деҳ» -> `include_archived=true`", async () => {
    const http = setup({});
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    await userEvent.click(screen.getByLabelText(t("construction.common.includeArchived")));

    await waitFor(() => {
      expect(http.last(DOCUMENTS)?.params?.include_archived).toBe(true);
    });
  });

  it("ҳангоми филтри фаъол ва натиҷаи холӣ матни ДИГАР медиҳад", async () => {
    let first = true;
    setup({
      handlers: {
        [DOCUMENTS]: () => {
          if (first) {
            first = false;
            return paginated([makeDocumentListItem()]);
          }
          return paginated([]);
        },
      },
    });
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("construction.documents.filter.status")),
      "issued"
    );

    expect(await screen.findByText(t("construction.common.noResults"))).toBeInTheDocument();
  });
});

describe("иҷозати сохтан", () => {
  it("бе `construction.manage` тугмаи «Ҳуҷҷати нав» нест", async () => {
    setup({ permissions: ["construction.view"] });
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    expect(
      screen.queryByRole("link", { name: /Ҳуҷҷати нав|Новый документ|New document/ })
    ).toBeNull();
  });

  it("бо `construction.manage` истиноди сохтан пайдо мешавад", async () => {
    setup({ permissions: ["construction.view", "construction.manage"] });
    renderWithLocale(<DocumentsPage />);
    await screen.findByText("AR-001");

    const link = screen.getByRole("link", { name: "Ҳуҷҷати нав" });
    expect(link).toHaveAttribute("href", "/construction/documents/new");
  });
});

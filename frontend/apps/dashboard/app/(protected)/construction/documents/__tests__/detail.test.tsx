// Тестҳои саҳифаи `/construction/documents/[documentId]`.
//
// СЕ САМТИ АСОСӢ:
//   1. МАТРИТСАИ ГУЗАРИШ — тугма танҳо он гоҳ ҳаст, ки ҳам ҲОЛАТ иҷозат
//      медиҳад, ҳам ИҶОЗАТ; вагарна корбар ваъдаи дурӯғ мегирад (пахш -> 422);
//   2. `expected_version` — ҳар mutation онро аз ҷавоби ОХИРИНи сервер
//      мефиристад, на бо даст ҳисоб мекунад;
//   3. 404 — ҳуҷҷати махфӣ ва ҳуҷҷати набуда ЯК ҷавоб медиҳанд (қоидаи
//      `restrict_visible`), ва саҳифа сафед намемонад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeConstructionClient,
  makeDocument,
  makeProject,
  makeRevision,
  type RouteHandler,
  type TestConstructionHttp,
} from "../../../../features/construction/docs/__tests__/_support";
import DetailPage from "../[documentId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const BASE = "/construction/documents/doc-1/";
const SUBMIT = `${BASE}submit-review/`;

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
  status?: "draft" | "under_review" | "approved" | "issued" | "archived";
}): TestConstructionHttp {
  const handlers: Record<string, RouteHandler> = {
    [BASE]: () => makeDocument({ status: options.status ?? "draft" }),
    [`${BASE}revisions/`]: () => [makeRevision()],
    [`${BASE}approvals/`]: () => [],
    [`${BASE}distributions/`]: () => [],
    [`${BASE}history/`]: () => [],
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
  resetNavigation("/construction/documents/doc-1");
  setTestParams({ documentId: "doc-1" });
  auth.state = null;
});

describe("матритсаи амалҳо", () => {
  it("дар `draft` бо `construction.manage` танҳо «ба баррасӣ» ҳаст", async () => {
    setup({ permissions: ["construction.view", "construction.manage"], status: "draft" });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });

    expect(
      screen.getByRole("button", { name: t("construction.documents.action.submitReview") })
    ).toBeInTheDocument();
    // `archive` иҷозати ҷудогона дорад — бе он тугма нест.
    expect(
      screen.queryByRole("button", { name: t("construction.documents.action.archive") })
    ).toBeNull();
    // Тасдиқ дар `draft` умуман имконнопазир аст.
    expect(
      screen.queryByRole("button", { name: t("construction.documents.action.approve") })
    ).toBeNull();
  });

  it("дар `under_review` тасдиқ/рад танҳо бо `construction.approve`", async () => {
    setup({ permissions: ["construction.view"], status: "under_review" });
    const { unmount } = renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });
    expect(
      screen.queryByRole("button", { name: t("construction.documents.action.approve") })
    ).toBeNull();
    unmount();

    setup({ permissions: ["construction.view", "construction.approve"], status: "under_review" });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });
    expect(
      screen.getByRole("button", { name: t("construction.documents.action.approve") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("construction.documents.action.reject") })
    ).toBeInTheDocument();
  });

  it("дар `archived` ҳеҷ амал нест", async () => {
    setup({
      permissions: [
        "construction.view",
        "construction.manage",
        "construction.approve",
        "construction.archive",
      ],
      status: "archived",
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });

    for (const action of ["submitReview", "approve", "reject", "issue", "supersede", "archive"]) {
      expect(document.querySelector(`[data-action="${action}"]`)).toBeNull();
    }
  });
});

describe("`expected_version`", () => {
  it("«ба баррасӣ» версияро аз ҷавоби сервер мефиристад", async () => {
    const http = setup({
      permissions: ["construction.view", "construction.manage"],
      status: "draft",
      handlers: { [SUBMIT]: () => makeDocument({ status: "under_review", row_version: 4 }) },
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("construction.documents.action.submitReview") })
    );
    await userEvent.type(
      await screen.findByLabelText(/Тасдиқкунандагон/),
      "11111111-1111-1111-1111-111111111111"
    );
    // Тугмаи тасдиқ дар ДОХИЛИ диалог аст ва ҳамон номро дорад, ки тугмаи
    // кушоянда — бе `within` дархост ду унсур меёфт.
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: t("construction.documents.action.submitReview"),
      })
    );

    await waitFor(() => expect(http.last(SUBMIT)).toBeDefined());
    const body = http.last(SUBMIT)?.body as {
      expected_version?: number;
      approver_ids?: string[];
    };
    // `makeDocument` версияи 3 медиҳад — маҳз ҳамон рақам бояд равад.
    expect(body.expected_version).toBe(3);
    expect(body.approver_ids).toEqual(["11111111-1111-1111-1111-111111111111"]);
  });

  it("409 `stale_version` диалоги «нав кунед»-ро мекушояд", async () => {
    setup({
      permissions: ["construction.view", "construction.manage"],
      status: "draft",
      handlers: {
        [SUBMIT]: () => {
          throw new ApiClientError(409, {
            code: "stale_version",
            message: "stale",
            details: null,
            request_id: "req-9",
          });
        },
      },
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "AR-001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("construction.documents.action.submitReview") })
    );
    await userEvent.type(
      await screen.findByLabelText(/Тасдиқкунандагон/),
      "11111111-1111-1111-1111-111111111111"
    );
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: t("construction.documents.action.submitReview"),
      })
    );

    // Диалоги ихтилофи версия матни ХУДРО дорад ва аз паёми оддии хато фарқ
    // мекунад — вагарна корбар намедонист, ки бояд саҳифаро нав кунад.
    expect(
      await screen.findByText(t("construction.errors.stale_version"))
    ).toBeInTheDocument();
  });
});

describe("ҳолати «ёфт нашуд»", () => {
  it("404 экрани сафед намедиҳад ва тавзеҳи фаҳмо дорад", async () => {
    setup({
      handlers: {
        [BASE]: () => {
          throw new ApiClientError(404, {
            code: "not_found",
            message: "no",
            details: null,
            request_id: "req-1",
          });
        },
      },
    });
    renderWithLocale(<DetailPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(t("construction.common.notFoundTitle"))).toBeInTheDocument();
  });
});

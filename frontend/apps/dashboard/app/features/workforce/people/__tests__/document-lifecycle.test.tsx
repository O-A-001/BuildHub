// Давраи ҳаёти ҳуҷҷати корманд (8.8) дар dashboard.
//
// *** ЧАРО ИН ТЕСТ ҲАСТ ***
// То ин ҷо реестри ҳуҷҷатҳо ТАНҲО хониш буд: 7 методи `workerDocuments.*`
// (create/update/remove/verify/reject/revoke/downloadUrl) ҳеҷ истеъмолкунанда
// надоштанд ва ҳуҷҷатро танҳо аз Django admin илова/тасдиқ кардан мумкин буд.
// Ин ҳалкунанда аст, зеро `SiteAccessRule.require_*` маҳз ба эътибори ҳуҷҷат
// такя мекунад — бе ин UI дастрасии объектро идора кардан ғайриимкон аст.
//
// Тест ба РОҲ ва БАДАНи воқеии дархост нигоҳ мекунад (дарзи иваз танҳо
// шабака аст), бинобар ин «тест сабз, саҳифа ба роҳи дигар меравад» намешавад.
//
// Матритсаи гузариш АЙНАН аз `services_safety.py`:
//   verify  — танҳо `pending` ва на `expired`;
//   reject  — танҳо `pending`, сабаб ҲАТМӢ;
//   revoke  — `pending` ё `valid`, сабаб ҲАТМӢ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  documentAction,
  documentDetail,
  makeDocument,
  makeDocumentType,
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "./_support";
import { DocumentRegistryView } from "../document-views";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MANAGE = "workforce.manage_documents";
const VERIFY = "workforce.verify_documents";
const SENSITIVE = "workforce.view_sensitive";

const DOWNLOAD_URL = `${PATHS.documents}doc-1/download-url/`;

function setup(
  options: {
    permissions?: readonly string[];
    handlers?: Record<string, RouteHandler>;
  } = {}
): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [PATHS.documents]: () =>
      paginated([makeDocument({ status: "pending", derived_status: "pending" })]),
    [PATHS.documentTypes]: () => paginated([makeDocumentType()]),
    [PATHS.workers]: () => paginated([makeWorker()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", MANAGE, VERIFY],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/documents");
  auth.state = null;
});

describe("давраи ҳаёти ҳуҷҷат", () => {
  it("тугмаи «иловаи ҳуҷҷат» ҳаст ва POST-и воқеӣ мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.documents.title") });
    await user.click(screen.getByRole("button", { name: t("workforce.documents.createTitle") }));

    const dialog = await screen.findByRole("dialog");
    // Интихобкунандаи корманд аз `workers/` пур мешавад — на майдони UUID-и хом.
    await waitFor(() => expect(http.last(PATHS.workers)).toBeDefined());

    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-1"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.type"))),
      "dt-1"
    );
    await user.type(
      within(dialog).getByLabelText(new RegExp(t("workforce.documents.issuedDate"))),
      "2026-08-01"
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.create") })
    );

    // Баъди POST реестр аз нав хонда мешавад, бинобар ин `last` ҳатман
    // `getList` аст — маҳз худи POST-ро меҷӯем.
    const posted = () =>
      http.requests.find(
        (request) => request.method === "post" && request.path === PATHS.documents
      );
    await waitFor(() => expect(posted()).toBeDefined());
    expect(posted()?.body).toMatchObject({
      worker: "wrk-1",
      document_type: "dt-1",
      issued_date: "2026-08-01",
    });
  });

  it("тасдиқ `verify/` бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");
    await user.click(screen.getByRole("button", { name: t("workforce.common.action.verify") }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => expect(http.last(documentAction("doc-1", "verify"))).toBeDefined());
    expect(http.last(documentAction("doc-1", "verify"))?.body).toMatchObject({
      expected_version: 3,
    });
  });

  it("рад БЕ сабаб намеравад — сабаб ҳатмист", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");
    await user.click(screen.getByRole("button", { name: t("workforce.common.action.reject") }));

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: t("workforce.common.confirm") });
    expect(confirm).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.reason"))),
      "Скан хонда намешавад"
    );
    await user.click(confirm);

    await waitFor(() => expect(http.last(documentAction("doc-1", "reject"))).toBeDefined());
    expect(http.last(documentAction("doc-1", "reject"))?.body).toMatchObject({
      reason: "Скан хонда намешавад",
      expected_version: 3,
    });
  });

  it("бекоркунии эътибор ҳам сабаб мехоҳад ва роҳи худро мезанад", async () => {
    const http = setup({
      handlers: {
        [PATHS.documents]: () =>
          paginated([makeDocument({ status: "valid", derived_status: "valid" })]),
      },
    });
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");
    await user.click(screen.getByRole("button", { name: t("workforce.documents.revokeAction") }));

    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.reason"))),
      "Ҳуҷҷат қалбакӣ"
    );
    await user.click(within(dialog).getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => expect(http.last(documentAction("doc-1", "revoke"))).toBeDefined());
    expect(http.last(documentAction("doc-1", "revoke"))?.body).toMatchObject({
      reason: "Ҳуҷҷат қалбакӣ",
    });
  });

  it("таҳрир PATCH-и қисман, ҳазф DELETE бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");

    await user.click(screen.getByRole("button", { name: t("workforce.common.action.edit") }));
    const editDialog = await screen.findByRole("dialog");
    const expiry = within(editDialog).getByLabelText(
      new RegExp(t("workforce.documents.expiryDate"))
    );
    await user.clear(expiry);
    await user.type(expiry, "2027-01-01");
    await user.click(
      within(editDialog).getByRole("button", { name: t("workforce.common.action.save") })
    );

    await waitFor(() => expect(http.last(documentDetail("doc-1"))?.method).toBe("patch"));
    expect(http.last(documentDetail("doc-1"))?.body).toMatchObject({
      expiry_date: "2027-01-01",
      expected_version: 3,
    });

    await user.click(screen.getByRole("button", { name: t("workforce.common.action.delete") }));
    const deleteDialog = await screen.findByRole("dialog");
    await user.click(
      within(deleteDialog).getByRole("button", { name: t("workforce.common.confirm") })
    );

    await waitFor(() => expect(http.last(documentDetail("doc-1"))?.method).toBe("del"));
    expect(http.last(documentDetail("doc-1"))?.body).toMatchObject({ expected_version: 3 });
  });

  it("боргирии скан аз роҳи `download-url/` меравад (иҷозати иловагӣ)", async () => {
    const http = setup({
      permissions: ["workforce.view", MANAGE, VERIFY, SENSITIVE],
      handlers: {
        // Тугмаи боргирӣ танҳо вақте пайдо мешавад, ки скани воқеӣ ҳаст.
        [PATHS.documents]: () =>
          paginated([makeDocument({ status: "pending", derived_status: "pending", file: "f-1" })]),
        [DOWNLOAD_URL]: () => ({ url: "https://files.test/doc-1", expires_in: 60 }),
      },
    });
    const user = userEvent.setup();
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");
    await user.click(screen.getByRole("button", { name: t("workforce.common.action.download") }));

    await waitFor(() => expect(http.last(DOWNLOAD_URL)).toBeDefined());
  });

  it("бе иҷозат ягон тугмаи тағйирдиҳанда нест", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<DocumentRegistryView />);

    await screen.findByText("Салим Раҳимов");

    expect(
      screen.queryByRole("button", { name: t("workforce.documents.createTitle") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.verify") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.reject") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.delete") })).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.download") })
    ).toBeNull();
  });
});

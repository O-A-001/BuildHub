// CRUD-и сертификати корманд (8.2) дар реестри dashboard.
//
// То ин ҷо аз `workerCertifications.*` танҳо `verify` истеъмолкунанда дошт:
// сертификатро илова/таҳрир/ҳазф кардан фақат аз Django admin мумкин буд, ҳол
// он ки маҳз ҳамин сертификатҳо дар `SiteAccessRule.required_certification_types`
// дарвозаи объектро мебанданд.
//
// Иҷозати CRUD `workforce.manage_skills` аст (`_CRUD_PERMISSIONS`-и
// `views_qualification.py`), тасдиқ бошад `workforce.verify_certification` —
// ду иҷозати ҶУДО.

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
  makeCertification,
  makeCertificationType,
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "./_support";
import { CertificationRegistryView } from "../certification-views";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MANAGE = "workforce.manage_skills";
const DETAIL = `${PATHS.certifications}cert-1/`;

function setup(
  options: {
    permissions?: readonly string[];
    handlers?: Record<string, RouteHandler>;
  } = {}
): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [PATHS.certifications]: () => paginated([makeCertification()]),
    [PATHS.certificationTypes]: () => paginated([makeCertificationType()]),
    [PATHS.workers]: () => paginated([makeWorker()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", MANAGE],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/certifications");
  auth.state = null;
});

describe("CRUD-и сертификат", () => {
  it("сертификати нав POST-и воқеӣ мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<CertificationRegistryView />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.certifications.title") });
    await user.click(
      screen.getByRole("button", { name: t("workforce.certifications.createTitle") })
    );

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(http.last(PATHS.workers)).toBeDefined());

    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-1"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.type"))),
      "ct-1"
    );
    await user.type(
      within(dialog).getByLabelText(new RegExp(t("workforce.certifications.issuedDate"))),
      "2026-08-01"
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.create") })
    );

    const posted = () =>
      http.requests.find(
        (request) => request.method === "post" && request.path === PATHS.certifications
      );
    await waitFor(() => expect(posted()).toBeDefined());
    expect(posted()?.body).toMatchObject({
      worker: "wrk-1",
      certification_type: "ct-1",
      issued_date: "2026-08-01",
    });
  });

  it("таҳрир PATCH ва ҳазф DELETE бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<CertificationRegistryView />);

    await screen.findByText("Салим Раҳимов");

    await user.click(screen.getByRole("button", { name: t("workforce.common.action.edit") }));
    const editDialog = await screen.findByRole("dialog");
    const issuedBy = within(editDialog).getByLabelText(
      new RegExp(t("workforce.certifications.issuedBy"))
    );
    await user.clear(issuedBy);
    await user.type(issuedBy, "Маркази омӯзиш");
    await user.click(
      within(editDialog).getByRole("button", { name: t("workforce.common.action.save") })
    );

    await waitFor(() => expect(http.last(DETAIL)?.method).toBe("patch"));
    expect(http.last(DETAIL)?.body).toMatchObject({
      issued_by: "Маркази омӯзиш",
      expected_version: 3,
    });

    await user.click(screen.getByRole("button", { name: t("workforce.common.action.delete") }));
    const deleteDialog = await screen.findByRole("dialog");
    await user.click(
      within(deleteDialog).getByRole("button", { name: t("workforce.common.confirm") })
    );

    await waitFor(() => expect(http.last(DETAIL)?.method).toBe("del"));
    expect(http.last(DETAIL)?.body).toMatchObject({ expected_version: 3 });
  });

  it("бе `manage_skills` тугмаҳои CRUD нестанд", async () => {
    setup({ permissions: ["workforce.view", "workforce.verify_certification"] });
    renderWithLocale(<CertificationRegistryView />);

    await screen.findByText("Салим Раҳимов");

    expect(
      screen.queryByRole("button", { name: t("workforce.certifications.createTitle") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.edit") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.delete") })).toBeNull();
  });
});

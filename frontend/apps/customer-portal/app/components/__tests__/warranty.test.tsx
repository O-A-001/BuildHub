// Кафолат дар кабинети харидор (Phase 9.8).
//
// Даъвоҳои муҳим:
//   * ҳолати ХОМ (`under_review`, `in_progress`) ва категорияи ХОМ
//     (`plumbing`) ҳеҷ гоҳ дар DOM нестанд (§96);
//   * мӯҳлати кафолат ҳамчун ҶУМЛА («Амал мекунад» / «Мӯҳлат гузашт») меояд
//     ва `is_active` аз СЕРВЕР гирифта мешавад — на аз соати дастгоҳ;
//   * `warranty_expired` (422) ҷумлаи ХУДРО мегирад, на «хатои номаълум»;
//   * даъвои ПӮШИДА акси нав қабул намекунад ва экран инро ошкоро мегӯяд.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import WarrantyDetailPage from "../../(portal)/warranty/[requestId]/page";
import NewWarrantyRequestPage from "../../(portal)/warranty/new/page";
import WarrantyPage from "../../(portal)/warranty/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_PROPERTY_ID,
  FAKE_WARRANTY_ID,
  fakeMe,
  fakePropertyListItem,
  fakeWarrantyPeriod,
  fakeWarrantyRequest,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const LIST_PATH = "/portal/warranty/";
const PERIODS_PATH = "/portal/warranty/periods/";
const DETAIL_PATH = `/portal/warranty/${FAKE_WARRANTY_ID}/`;
const PROPERTIES_PATH = "/portal/properties/";

/** Кодҳои ХОМ, ки ҳеҷ гоҳ ба экран намебароянд. */
const RAW_CODES = ["under_review", "in_progress", "plumbing", "structure", "submitted"];

describe("warranty list", () => {
  beforeEach(() => {
    resetNavigation("/warranty");
  });

  it("writes the claim state and the topic as sentences", async () => {
    installFetch({
      ...SESSION,
      [PERIODS_PATH]: { status: 200, body: [fakeWarrantyPeriod()] },
      [LIST_PATH]: { status: 200, body: page([fakeWarrantyRequest()]) },
    });
    renderPortal(<WarrantyPage />);

    expect(
      await screen.findByText(t("customerPortal.warranty.status.under_review"))
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(t("customerPortal.warranty.category.plumbing")).length
    ).toBeGreaterThan(0);

    const text = document.body.textContent ?? "";
    for (const raw of RAW_CODES) {
      expect(text, raw).not.toContain(raw);
    }
    expect(text).not.toContain("customerPortal.");
  });

  it("shows the warranty window with the server's own active flag", async () => {
    installFetch({
      ...SESSION,
      [PERIODS_PATH]: { status: 200, body: [fakeWarrantyPeriod({ is_active: false })] },
      [LIST_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<WarrantyPage />);

    expect(
      await screen.findByText(t("customerPortal.warranty.periods.expired"))
    ).toBeInTheDocument();
    // Навъи давра — ҷумла, на `structure`.
    expect(
      screen.getByText(t("customerPortal.warranty.type.structure"))
    ).toBeInTheDocument();
  });

  it("keeps the claim list alive when only the warranty window fails", async () => {
    installFetch({
      ...SESSION,
      [PERIODS_PATH]: apiError(500, "internal_error"),
      [LIST_PATH]: { status: 200, body: page([fakeWarrantyRequest()]) },
    });
    renderPortal(<WarrantyPage />);

    expect(
      await screen.findByText(t("customerPortal.errors.internal_error"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.warranty.status.under_review"))
    ).toBeInTheDocument();
  });

  it("explains an empty claim list", async () => {
    installFetch({
      ...SESSION,
      [PERIODS_PATH]: { status: 200, body: [] },
      [LIST_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<WarrantyPage />);

    expect(await screen.findByText(t("customerPortal.warranty.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.warranty.periods.empty"))).toBeInTheDocument();
  });
});

describe("new warranty claim", () => {
  beforeEach(() => {
    resetNavigation("/warranty/new");
  });

  it("turns an expired warranty (422) into an actionable sentence", async () => {
    installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([fakePropertyListItem()]) },
      [LIST_PATH]: apiError(422, "warranty_expired"),
    });
    renderPortal(<NewWarrantyRequestPage />);

    await userEvent.selectOptions(
      await screen.findByLabelText(t("customerPortal.warranty.form.property")),
      FAKE_PROPERTY_ID
    );
    await userEvent.type(
      screen.getByLabelText(t("customerPortal.warranty.form.description")),
      "Об мечакад"
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.warranty.form.submit") })
    );

    expect(
      await screen.findByText(t("customerPortal.warranty.form.error.expired"))
    ).toBeInTheDocument();
    // «Хатои номаълум» ин ҷо мамнӯъ аст.
    expect(
      screen.queryByText(t("customerPortal.errors.unknown"))
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(t("customerPortal.warranty.form.error.failed"))
    ).not.toBeInTheDocument();
  });

  it("explains that the claim opens only after the handover", async () => {
    installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([fakePropertyListItem()]) },
      [LIST_PATH]: apiError(422, "warranty_request_invalid"),
    });
    renderPortal(<NewWarrantyRequestPage />);

    await userEvent.selectOptions(
      await screen.findByLabelText(t("customerPortal.warranty.form.property")),
      FAKE_PROPERTY_ID
    );
    await userEvent.type(
      screen.getByLabelText(t("customerPortal.warranty.form.description")),
      "Об мечакад"
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.warranty.form.submit") })
    );

    expect(
      await screen.findByText(t("customerPortal.warranty.form.error.notHandedOver"))
    ).toBeInTheDocument();
  });

  it("asks for the apartment and the description before sending anything", async () => {
    const installed = installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([fakePropertyListItem()]) },
    });
    renderPortal(<NewWarrantyRequestPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("customerPortal.warranty.form.submit") })
    );

    expect(
      screen.getByText(t("customerPortal.warranty.form.error.required"))
    ).toBeInTheDocument();
    expect(installed.calls.some((row) => row.method === "POST" && row.url.endsWith(LIST_PATH))).toBe(
      false
    );
  });

  it("sends the claim without `allow_expired` — that flag is staff-only", async () => {
    const installed = installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([fakePropertyListItem()]) },
      [LIST_PATH]: { status: 201, body: fakeWarrantyRequest() },
    });
    renderPortal(<NewWarrantyRequestPage />);

    await userEvent.selectOptions(
      await screen.findByLabelText(t("customerPortal.warranty.form.property")),
      FAKE_PROPERTY_ID
    );
    await userEvent.type(
      screen.getByLabelText(t("customerPortal.warranty.form.description")),
      "Об мечакад"
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.warranty.form.submit") })
    );

    const call = installed.calls.find(
      (row) => row.method === "POST" && row.url.endsWith(LIST_PATH)
    );
    expect(call?.body).toMatchObject({ property: FAKE_PROPERTY_ID, category: "other" });
    expect(call?.body).not.toHaveProperty("allow_expired");
    expect(call?.body).not.toHaveProperty("status");
  });
});

describe("warranty claim detail", () => {
  beforeEach(() => {
    resetNavigation(`/warranty/${FAKE_WARRANTY_ID}`);
    setTestParams({ requestId: FAKE_WARRANTY_ID });
  });

  it("builds the claim timeline from the dates the customer actually gets", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakeWarrantyRequest({
          status: "scheduled",
          scheduled_at: "2026-09-20T09:00:00Z",
        }),
      },
    });
    renderPortal(<WarrantyDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.warranty.timeline.created"))
    ).toBeInTheDocument();
    // Ҳолати «Ташриф таъин шуд» ва сатри хатти вақт ҳамон ҷумларо доранд —
    // ин қасдан аст: харидор дар ҳарду ҷой ЯК ибораро мебинад.
    expect(
      screen.getAllByText(t("customerPortal.warranty.timeline.scheduled")).length
    ).toBeGreaterThan(0);
    // Даъво ҳанӯз ҳал нашудааст — хатти вақт МАҲЗ ду сатр дорад.
    //
    // Санҷиш дар доираи худи бахш меравад, на дар тамоми саҳифа: барчаспи
    // `field.resolvedAt` ҳамон ҷумларо дорад («Ҳал шуд») ва ҷустуҷӯи умумӣ
    // онро мегирифт. Ин такрор қасдан аст — харидор дар ҳарду ҷой ЯК ибораро
    // мебинад.
    const timeline = screen
      .getByRole("heading", { name: t("customerPortal.warranty.timeline.title") })
      .closest("section");
    expect(timeline?.querySelectorAll(".plain-list > li")).toHaveLength(2);
  });

  it("shows the rejection reason next to the rejected state", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakeWarrantyRequest({
          status: "rejected",
          is_open: false,
          reject_reason: "Ин корҳо ба кафолат дохил намешаванд.",
        }),
      },
    });
    renderPortal(<WarrantyDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.warranty.status.rejected"))
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ин корҳо ба кафолат дохил намешаванд.")
    ).toBeInTheDocument();
  });

  it("closes the photo box once the claim is closed", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeWarrantyRequest({ status: "closed", is_open: false }) },
    });
    renderPortal(<WarrantyDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.warranty.evidence.unavailable"))
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(t("customerPortal.warranty.evidence.add"))
    ).not.toBeInTheDocument();
  });

  it("offers the photo box while the claim is open", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakeWarrantyRequest() } });
    renderPortal(<WarrantyDetailPage />);

    expect(
      await screen.findByLabelText(t("customerPortal.warranty.evidence.add"))
    ).toBeInTheDocument();
  });
});

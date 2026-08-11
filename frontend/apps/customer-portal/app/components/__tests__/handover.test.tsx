// Қабули квартира дар кабинети харидор (Phase 9.8).
//
// Даъвоҳои муҳим:
//   * ҳолати ХОМи раванд (`ready_for_acceptance`, `inspection_in_progress`,
//     `issues_found`) ҲЕҶ ГОҲ дар DOM нест — харидор ҷумларо мебинад (§96);
//   * blocker ҳамчун МАТНи фаҳмо меояд, на ҳамчун код: сарҳади муштарӣ
//     умуман кодро намедиҳад ва экран `readiness`/`blockers_count`-ро ба
//     ҷумлаи «чӣ бояд шавад» табдил медиҳад;
//   * қабул диалоги тасдиқ дорад — як клик санадро имзо намекунад;
//   * қабули ТАКРОРӢ (409) ҳамчун «шумо аллакай қабул кардаед» навишта
//     мешавад, на ҳамчун хатои техникӣ;
//   * ҳеҷ майдони ДОХИЛӢ (`note`, `blockers_snapshot`, `construction_defect`)
//     ба экран намебарояд.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import HandoverDetailPage from "../../(portal)/handover/[handoverId]/page";
import HandoverPage from "../../(portal)/handover/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_HANDOVER_ID,
  fakeHandoverDetail,
  fakeHandoverListItem,
  fakeMe,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const LIST_PATH = "/portal/handover/";
const DETAIL_PATH = `/portal/handover/${FAKE_HANDOVER_ID}/`;
const ACCEPT_PATH = `/portal/handover/${FAKE_HANDOVER_ID}/accept/`;

/** Ҳолатҳо ва кодҳои ХОМ, ки ҳеҷ гоҳ ба экран намебароянд. */
const RAW_CODES = [
  "ready_for_acceptance",
  "inspection_in_progress",
  "issues_found",
  "awaiting_resolution",
  "not_applicable",
  "handover_act",
  "contract_missing",
  "payment_overdue",
];

describe("handover list", () => {
  beforeEach(() => {
    resetNavigation("/handover");
  });

  it("writes the process state as a sentence, never as a raw code", async () => {
    installFetch({
      ...SESSION,
      [LIST_PATH]: { status: 200, body: page([fakeHandoverListItem()]) },
    });
    renderPortal(<HandoverPage />);

    expect(
      await screen.findByText(t("customerPortal.handover.status.ready_for_acceptance"))
    ).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    for (const raw of RAW_CODES) {
      expect(text, raw).not.toContain(raw);
    }
    expect(text).not.toContain("customerPortal.");
  });

  it("turns readiness into «what still has to happen», not into a blocker code", async () => {
    installFetch({
      ...SESSION,
      [LIST_PATH]: {
        status: 200,
        body: page([
          fakeHandoverListItem({ readiness: false, blockers_count: 2, status: "preparing" }),
        ]),
      },
    });
    renderPortal(<HandoverPage />);

    expect(
      await screen.findByText(t("customerPortal.handover.readiness.notReady"))
    ).toBeInTheDocument();
    // Шумора бо МАТН меояд — рақами танҳо маънои худро надорад (§95).
    expect(
      screen.getByText(`${t("customerPortal.handover.readiness.blockers")}: 2`)
    ).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.handover.readiness.hint"))).toBeInTheDocument();
  });

  it("explains an empty list instead of showing a zero", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: { status: 200, body: page([]) } });
    renderPortal(<HandoverPage />);

    expect(await screen.findByText(t("customerPortal.handover.empty"))).toBeInTheDocument();
  });

  it("turns a backend error into a translated sentence", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: apiError(403, "customer_portal_disabled") });
    renderPortal(<HandoverPage />);

    expect(
      await screen.findByText(t("customerPortal.errors.customer_portal_disabled"))
    ).toBeInTheDocument();
  });
});

describe("handover detail", () => {
  beforeEach(() => {
    resetNavigation(`/handover/${FAKE_HANDOVER_ID}`);
    setTestParams({ handoverId: FAKE_HANDOVER_ID });
  });

  it("shows the checklist and the findings in the customer's words", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeHandoverDetail() },
    });
    renderPortal(<HandoverDetailPage />);

    expect(await screen.findByText("Тирезаҳо")).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.handover.result.ok"))).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.handover.result.issue"))).toBeInTheDocument();
    // Нуқс ва «кӣ хабар дод» — ҳарду ҷумла.
    expect(screen.getByText("Кафидаи девор дар ошхона")).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.handover.defects.open"))).toBeInTheDocument();
    // Ҳуҷҷат — навъи он ҳамчун матн. Дар fixture сарлавҳаи ҳуҷҷат ҳамон
    // ҷумларо дорад, бинобар ин `getAllByText` — ду сатр интизор аст.
    expect(
      screen.getAllByText(t("customerPortal.handover.documentType.handover_act")).length
    ).toBeGreaterThan(0);

    const text = document.body.textContent ?? "";
    for (const raw of RAW_CODES) {
      expect(text, raw).not.toContain(raw);
    }
    // Майдонҳои ДОХИЛӢ ҳатто дар тип нестанд — ва дар DOM низ.
    for (const internal of ["blockers_snapshot", "construction_defect", "status_cache", "visibility"]) {
      expect(text, internal).not.toContain(internal);
    }
  });

  it("asks for confirmation before signing the acceptance", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeHandoverDetail() },
    });
    renderPortal(<HandoverDetailPage />);

    const open = await screen.findByRole("button", {
      name: t("customerPortal.handover.accept.action"),
    });
    // То кушодани диалог тугмаи тасдиқ УМУМАН вуҷуд надорад.
    expect(
      screen.queryByRole("button", { name: t("customerPortal.handover.accept.confirm") })
    ).not.toBeInTheDocument();

    await userEvent.click(open);
    expect(
      screen.getByRole("button", { name: t("customerPortal.handover.accept.confirm") })
    ).toBeInTheDocument();
    // Матни диалог ошкоро мегӯяд, ки амал бекор карда намешавад.
    expect(screen.getByText(t("customerPortal.handover.accept.hint"))).toBeInTheDocument();
  });

  it("sends the row version and reports success in plain words", async () => {
    const installed = installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeHandoverDetail() },
      [ACCEPT_PATH]: {
        status: 200,
        body: fakeHandoverDetail({
          status: "accepted",
          accepted_by_customer: true,
          accepted_at: "2026-09-10T10:00:00Z",
        }),
      },
    });
    renderPortal(<HandoverDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("customerPortal.handover.accept.action") })
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.handover.accept.confirm") })
    );

    expect(
      await screen.findByText(t("customerPortal.handover.accept.success"))
    ).toBeInTheDocument();

    // Версия дар БАДАН меравад — вагарна ду клики паиҳам ду қабул месохтанд.
    const call = installed.calls.find((row) => row.url.endsWith(ACCEPT_PATH));
    expect(call?.body).toMatchObject({ expected_version: 3 });
  });

  it("reads a repeated acceptance (409) as «you already accepted»", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakeHandoverDetail(),
      },
      [ACCEPT_PATH]: apiError(409, "customer_handover_already_accepted"),
    });
    renderPortal(<HandoverDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("customerPortal.handover.accept.action") })
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.handover.accept.confirm") })
    );

    expect(
      await screen.findByText(t("customerPortal.handover.accept.already"))
    ).toBeInTheDocument();
    // Ҷумлаи умумии «нашуд» набояд пайдо шавад.
    expect(
      screen.queryByText(t("customerPortal.handover.accept.error.failed"))
    ).not.toBeInTheDocument();
  });

  it("reads a stale version (409) the same way — the row already moved", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeHandoverDetail() },
      [ACCEPT_PATH]: apiError(409, "stale_version"),
    });
    renderPortal(<HandoverDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("customerPortal.handover.accept.action") })
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.handover.accept.confirm") })
    );

    expect(
      await screen.findByText(t("customerPortal.handover.accept.already"))
    ).toBeInTheDocument();
  });

  it("hides the button when the process is not at the acceptance step", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakeHandoverDetail({ status: "preparing", readiness: false, blockers_count: 3 }),
      },
    });
    renderPortal(<HandoverDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.handover.accept.unavailable"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.handover.accept.action") })
    ).not.toBeInTheDocument();
  });

  it("says «you accepted» once the customer side is signed", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakeHandoverDetail({ status: "accepted", accepted_by_customer: true }),
      },
    });
    renderPortal(<HandoverDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.handover.accepted.customer"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.handover.accept.action") })
    ).not.toBeInTheDocument();
  });
});

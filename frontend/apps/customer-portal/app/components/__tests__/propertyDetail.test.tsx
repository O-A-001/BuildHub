// Тафсилоти квартира: маълумоти фаҳмо БЕ ягон коди дохилӣ.
//
// Муҳимтарин тести ин файл — «ҳеҷ UUID дар DOM». Ҷавоби backend UUID-ҳоро
// дорад (онҳо барои навигатсия лозиманд), бинобар ин ягона монеа маҳз ҳамин
// тест аст: як `{item.id}`-и тасодуфӣ дар JSX кофист, ки экрани харидор ба
// панели админ монанд шавад.

import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import PropertyDetailPage from "../../(portal)/properties/[propertyId]/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_CONTRACT_ID,
  FAKE_PROPERTY_ID,
  fakeBalance,
  fakeHandoverListItem,
  fakeMe,
  fakeProgressPublication,
  fakePropertyDetail,
  moneyText,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/**
 * Бахши `contract`-и ҷавоб — АЙНАН `PortalContractListSerializer`
 * (ҳамон serializer, ки `/portal/contracts/` мебарорад). Fixture майдонҳои
 * ҲАМОН serializer-ро дорад, на камтар ва на зиёдтар: дарси Phase 4.5 —
 * fixture-и хаёлӣ ҳарду тарафро сабз мекунад ва браузерро сафед.
 */
const CONTRACT_BLOCK = {
  id: FAKE_CONTRACT_ID,
  contract_number: "CSC-2026-000012",
  external_number: "",
  contract_type: "sale_contract",
  status: "awaiting_signature",
  currency: "TJS",
  contract_value: "540000.00",
  signed_date: null,
  effective_date: "2026-09-01",
  version: 2,
  unit_number: "12",
  project_name: "Сафед Дара",
};

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
  // Бахши «Молия» акнун маълумоти ВОҚЕӢ дорад (9.4/9.5) — бе ин роҳ саҳифа
  // хатои тавозунро нишон медод ва тестҳои дигар онро ҳамчун хатои квартира
  // мехонданд.
  "/portal/balance/": { status: 200, body: fakeBalance() },
  // Бахши «Рафти сохтмон» низ аз 9.6 маълумоти ВОҚЕӢ дорад. Пешфарз ХОЛӢ
  // аст: аксари тестҳои ин файл ба он дахл надоранд ва набудани роҳ 404
  // медод, ки ҳамчун хатои квартира хонда мешуд.
  "/portal/progress/": { status: 200, body: page([]) },
  // Бахши «Қабул» аз 9.8 маълумоти ВОҚЕӢ дорад — ҳамон сабаб, ҳамон
  // пешфарзи ХОЛӢ.
  "/portal/handover/": { status: 200, body: page([]) },
};

const DETAIL_PATH = `/portal/properties/${FAKE_PROPERTY_ID}/`;

/** UUID дар ҳар шакл (регистр фарқ надорад). */
const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("property detail page", () => {
  beforeEach(() => {
    resetNavigation(`/properties/${FAKE_PROPERTY_ID}`);
    setTestParams({ propertyId: FAKE_PROPERTY_ID });
  });

  it("shows the apartment data in plain words", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", {
        name: `${t("customerPortal.properties.field.unit")} 12`,
      })
    ).toBeInTheDocument();

    expect(screen.getByText("Сафед Дара")).toBeInTheDocument();
    expect(screen.getByText("ш. Душанбе, кӯчаи Рӯдакӣ 100")).toBeInTheDocument();
    // Масоҳат ҳамчун сатр формат мешавад (Decimal, на float).
    expect(screen.getByText(`62,50 ${t("customerPortal.common.value.squareMeters")}`)).toBeInTheDocument();
    expect(screen.getByText("50,00 %")).toBeInTheDocument();
    // Ҳолат — матн, на код.
    expect(
      screen.getByText(t("customerPortal.properties.status.contract_pending"))
    ).toBeInTheDocument();
  });

  it("leaks no internal identifier or internal code into the DOM", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);

    await screen.findByRole("heading", {
      name: `${t("customerPortal.properties.field.unit")} 12`,
    });

    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(UUID_PATTERN);
    // Ҳолати АНБОРи фурӯш (`unit.status`) ва навъи хоми ороиш — коди дохилӣ.
    for (const internal of ["sold", "turnkey", "internal_code", "notes", "row_version"]) {
      expect(text).not.toContain(internal);
    }
    // Навъи ороиш бо матни ОММАВӢ намоиш дода мешавад.
    expect(screen.getByText(translate("tg", "public.apartments.finishing.turnkey"))).toBeInTheDocument();
    // Ҳеҷ калиди тарҷумашуданашуда.
    expect(text).not.toContain("customerPortal.");
  });

  it("fills the contract block with the real contract, not a placeholder", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakePropertyDetail({ contract: CONTRACT_BLOCK }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.properties.section.contract"),
      })
    ).toBeInTheDocument();
    expect(screen.getByText("CSC-2026-000012")).toBeInTheDocument();
    // Маблағ АЙНАН ҳамон сатре, ки сервер дод — ҳеҷ ҳисоби маҳаллӣ.
    expect(screen.getByText(moneyText("tg", "540000.00", "TJS"))).toBeInTheDocument();
    // Ҳолат ва навъ ҳамчун ҶУМЛА, на ҳамчун коди backend.
    expect(
      screen.getByText(t("customerPortal.contracts.status.awaiting_signature"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.contracts.type.sale_contract"))
    ).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toContain("awaiting_signature");
    expect(text).not.toContain("sale_contract");
    // Истиноди худи шартнома — ҳамон сатре, ки `/contracts` мекушояд.
    expect(
      screen.getByRole("link", { name: t("customerPortal.contracts.open") })
    ).toHaveAttribute("href", `/contracts/${FAKE_CONTRACT_ID}`);
  });

  it("says no contract is open yet instead of «not available»", async () => {
    // Объекти танҳо БАНД: `contract` воқеан `null` аст. Ин ҳолати домен аст,
    // на нуқсони система — ва матн бояд маҳз ҳаминро бигӯяд.
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.properties.section.contract"),
      })
    ).toBeInTheDocument();
    // Матни ҲАМИН квартира, на ҷумлаи ГЛОБАЛии саҳифаи `/contracts` — сабабро
    // ниг. `(portal)/properties/[propertyId]/__tests__/contractBlock.test.tsx`.
    expect(screen.getByText(t("customerPortal.properties.contract.empty"))).toBeInTheDocument();
    // Роҳи «шартномаҳои ман» ҳатто дар ҳолати холӣ мемонад.
    expect(
      screen.getByRole("link", { name: t("customerPortal.contracts.title") })
    ).toHaveAttribute("href", "/contracts");
  });

  it("leaves no «not available yet» placeholder anywhere on the page", async () => {
    // Дар Phase 16 охирин placeholder бартараф шуд: ҳар панҷ бахши саҳифа
    // (квартира, шартнома, молия, сохтмон, қабул) манбаи ВОҚЕӢ дорад.
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakePropertyDetail({ contract: CONTRACT_BLOCK }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    await screen.findByRole("heading", {
      name: t("customerPortal.properties.section.contract"),
    });
    expect(
      screen.queryByText(t("customerPortal.properties.section.pending"))
    ).not.toBeInTheDocument();
  });

  it("fills the handover block with the real process, not a placeholder", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      "/portal/handover/": {
        status: 200,
        body: page([fakeHandoverListItem({ property_id: FAKE_PROPERTY_ID })]),
      },
    });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.properties.section.handover"),
      })
    ).toBeInTheDocument();
    // Ҳолат ҳамчун ҶУМЛА меояд, на ҳамчун `ready_for_acceptance`.
    expect(
      await screen.findByText(t("customerPortal.handover.status.ready_for_acceptance"))
    ).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toContain("ready_for_acceptance");
  });

  it("says the handover has not started when the row belongs to another unit", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      "/portal/handover/": {
        status: 200,
        body: page([fakeHandoverListItem({ property_id: "ffffffff-9999-9999-9999-999999999999" })]),
      },
    });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.handover.property.empty"))
    ).toBeInTheDocument();
  });

  it("fills the construction block with the published update, not a placeholder", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      "/portal/progress/": {
        status: 200,
        // Нашри сатҳи ЛОИҲА (`building.id === null`) низ ба ин объект тааллуқ
        // дорад — маҳз ин ҳолат филтри маҳаллиро месанҷад.
        body: page([
          fakeProgressPublication({
            building: { id: null, name: "", address: "" },
            building_percent: null,
          }),
        ]),
      },
    });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.properties.section.progress") })
    ).toBeInTheDocument();
    expect(await screen.findByText("Августи 2026")).toBeInTheDocument();
    // Истиноди лентаи пурраи ҳамин объект.
    expect(
      screen.getByRole("link", { name: t("customerPortal.progress.title") })
    ).toHaveAttribute("href", `/properties/${FAKE_PROPERTY_ID}/progress`);
  });

  it("fills the finance block with the numbers the server sent", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      "/portal/balance/": {
        status: 200,
        body: fakeBalance({ outstanding: "180000.00", overdue: "5000.00" }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.properties.section.finance") })
    ).toBeInTheDocument();
    // Айнан ҳамон сатре, ки сервер дод — ҳеҷ ҷамъи маҳаллӣ.
    expect(await screen.findByText(moneyText("tg", "180000.00", "TJS"))).toBeInTheDocument();
    expect(screen.getByText(moneyText("tg", "5000.00", "TJS"))).toBeInTheDocument();
  });

  it("says the floor plan is missing instead of showing a broken image", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.properties.plan.missing"))
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders the floor plan with a real alt text when it exists", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakePropertyDetail({ floor_plan_url: "https://cdn.example.com/plan.png" }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    const image = await screen.findByRole("img", {
      name: t("customerPortal.properties.plan.alt"),
    });
    expect(image).toHaveAttribute("src", "https://cdn.example.com/plan.png");
  });

  it("falls back to the missing sentence when the signed plan url has expired", async () => {
    // Ҳамон қарори саҳифаи «Рафти сохтмон»: хатои боркунӣ ба шохаи МАВҶУДАИ
    // «нақша нест» мебарад — ҷумла аллакай тарҷумашуда ва фаҳмост, ва иконкаи
    // шикастаи браузер дигар пайдо намешавад.
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakePropertyDetail({ floor_plan_url: "https://cdn.example.com/plan.png" }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    const image = await screen.findByRole("img", {
      name: t("customerPortal.properties.plan.alt"),
    });
    fireEvent.error(image);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.properties.plan.missing"))
    ).toBeInTheDocument();
  });

  it("writes «no data» for the empty fields instead of an empty cell", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: fakePropertyDetail({
          share_percent: null,
          started_at: null,
          building: { id: null, name: "", address: "" },
        }),
      },
    });
    renderPortal(<PropertyDetailPage />);

    const none = await screen.findAllByText(t("customerPortal.common.value.none"));
    // Бино, суроға, ҳисса ва санаи оғоз — чор майдони холӣ.
    expect(none.length).toBeGreaterThanOrEqual(4);
  });

  it("translates a 404 into a sentence and keeps a way back", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: apiError(404, "customer_property_not_found") });
    renderPortal(<PropertyDetailPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_property_not_found"));
    expect(alert.textContent).not.toContain("customer_property_not_found");
    expect(
      screen.getByRole("link", { name: t("customerPortal.common.action.back") })
    ).toHaveAttribute("href", "/properties");
  });
});

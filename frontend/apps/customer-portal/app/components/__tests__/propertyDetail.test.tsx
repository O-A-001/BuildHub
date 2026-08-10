// Тафсилоти квартира: маълумоти фаҳмо БЕ ягон коди дохилӣ.
//
// Муҳимтарин тести ин файл — «ҳеҷ UUID дар DOM». Ҷавоби backend UUID-ҳоро
// дорад (онҳо барои навигатсия лозиманд), бинобар ин ягона монеа маҳз ҳамин
// тест аст: як `{item.id}`-и тасодуфӣ дар JSX кофист, ки экрани харидор ба
// панели админ монанд шавад.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import PropertyDetailPage from "../../(portal)/properties/[propertyId]/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_PROPERTY_ID,
  fakeBalance,
  fakeMe,
  fakeProgressPublication,
  fakePropertyDetail,
  moneyText,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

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

  it("marks the contract/handover blocks as not available yet", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);

    for (const key of [
      "customerPortal.properties.section.contract",
      "customerPortal.properties.section.handover",
    ]) {
      expect(await screen.findByRole("heading", { name: t(key) })).toBeInTheDocument();
    }
    // «Молия» (9.4/9.5) ва «Рафти сохтмон» (9.6) дигар дар ин рӯйхат НЕСТАНД —
    // ҳарду маълумоти ВОҚЕӢ доранд.
    expect(
      screen.getAllByText(t("customerPortal.properties.section.pending"))
    ).toHaveLength(2);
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

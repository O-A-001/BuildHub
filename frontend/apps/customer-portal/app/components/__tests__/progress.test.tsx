// Рафти сохтмон дар кабинети харидор (Phase 9.6).
//
// *** ДАЪВОИ АСОСИИ ИН ФАЙЛ ***
// Маълумоти ДОХИЛИИ сохтмон дар DOM НЕСТ. Backend аллакай ду қабати филтр
// дорад (snapshot ҳангоми нашр + allowlist ҳангоми хониш), вале маҳз ин тест
// қабати СЕЮМро месозад: агар рӯзе serializer майдони нав диҳад ва касе онро
// ба JSX часпонад, гейт фавран сурх мешавад. Рӯйхат аз docstring-и
// `serializers_portal_progress.py` гирифта шудааст.
//
// Даъвоҳои дигар:
//   * ҳолати нашр (`published`/`draft`) ба экран намебарояд;
//   * пешгӯӣ ТАНҲО моҳ аст ва ҳамеша бо ҷумлаи «ин тахмин аст»;
//   * акс `alt`-и ҳақиқӣ дорад (§95).

import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import ProgressPage from "../../(portal)/progress/page";
import PropertyProgressPage from "../../(portal)/properties/[propertyId]/progress/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_PROPERTY_ID,
  fakeMe,
  fakeProgressPublication,
  fakePropertyDetail,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const PROGRESS_PATH = "/portal/progress/";
const DETAIL_PATH = `/portal/properties/${FAKE_PROPERTY_ID}/`;

/**
 * Калидҳо ва қиматҳое, ки ҳеҷ гоҳ ба кабинети харидор намебароянд.
 * Сарчашма: docstring-и `serializers_portal_progress.py` («ЧИ ҲЕҶ ГОҲ
 * НАМЕБАРОЯД») ва `models_progress.py`.
 */
const INTERNAL_MARKERS = [
  "variance",
  "at_risk",
  "is_stale",
  "schedule_delay_days",
  "forecast_completion",
  "wbs",
  "contractor",
  "cost",
  "own_percent",
  "source_snapshot",
  "row_version",
];

describe("progress feed", () => {
  beforeEach(() => {
    resetNavigation("/progress");
  });

  it("shows the published update in plain words", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: { status: 200, body: page([fakeProgressPublication()]) },
    });
    renderPortal(<ProgressPage />);

    expect(
      await screen.findByRole("heading", { name: "Августи 2026" })
    ).toBeInTheDocument();
    expect(screen.getByText("Фасади блоки А ба анҷом расид.")).toBeInTheDocument();
    // Фоиз ҳамчун сатр формат мешавад (Decimal, на float).
    expect(screen.getByText("42,5 %")).toBeInTheDocument();
    expect(screen.getByText("51,0 %")).toBeInTheDocument();
    // Марра — ном + санаи ВОҚЕӢ.
    expect(screen.getByText(/Бом пӯшида шуд/)).toBeInTheDocument();
  });

  it("leaks no internal construction data into the DOM", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: { status: 200, body: page([fakeProgressPublication()]) },
    });
    renderPortal(<ProgressPage />);

    await screen.findByRole("heading", { name: "Августи 2026" });

    const text = document.body.textContent ?? "";
    for (const marker of INTERNAL_MARKERS) {
      expect(text, marker).not.toContain(marker);
    }
    // Ҳолати нашр низ ҳолати ДОХИЛӢ аст: барои харидор танҳо нашри
    // `published` вуҷуд дорад.
    for (const raw of ["published", "unpublished", "draft"]) {
      expect(text, raw).not.toContain(raw);
    }
    expect(text).not.toContain("customerPortal.");
  });

  it("gives only a forecast MONTH and says it is an expectation", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: { status: 200, body: page([fakeProgressPublication()]) },
    });
    renderPortal(<ProgressPage />);

    await screen.findByRole("heading", { name: "Августи 2026" });

    const text = document.body.textContent ?? "";
    // Моҳ ва сол — БЕ рӯз.
    expect(text).toContain("03.2027");
    expect(text).not.toContain("2027-03-01");
    expect(text).toContain(t("customerPortal.progress.forecast.hint"));
  });

  it("hides the forecast block entirely when the company did not open it", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: {
        status: 200,
        body: page([fakeProgressPublication({ forecast_month: null })]),
      },
    });
    renderPortal(<ProgressPage />);

    await screen.findByRole("heading", { name: "Августи 2026" });
    // «Маълумот нест» ин ҷо низ як навъ ваъда мебуд — бахш умуман нест.
    expect(
      screen.queryByText(new RegExp(t("customerPortal.progress.field.forecastMonth")))
    ).not.toBeInTheDocument();
  });

  it("gives every photo a real alt text", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: { status: 200, body: page([fakeProgressPublication()]) },
    });
    renderPortal(<ProgressPage />);

    const image = await screen.findByRole("img", { name: "Фасади блоки А" });
    expect(image).toHaveAttribute("src", "https://cdn.example.com/progress-1.jpg");
  });

  it("falls back to the empty sentence when a signed photo url has expired", async () => {
    // *** ЧАРО ИН ТЕСТ ***
    //
    // `url` URL-и ИМЗОШУДАИ S3 аст ва МӮҲЛАТ дорад. То ин ҷо `onError` дар
    // ТАМОМИ `frontend/apps` ягон бор истифода нашуда буд, яъне саҳифаи
    // кушодамонда пас аз мӯҳлат иконкаи шикастаи браузерро нишон медод.
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: { status: 200, body: page([fakeProgressPublication()]) },
    });
    renderPortal(<ProgressPage />);

    const image = await screen.findByRole("img", { name: "Фасади блоки А" });
    fireEvent.error(image);

    expect(screen.queryByRole("img", { name: "Фасади блоки А" })).not.toBeInTheDocument();
    // Ягона акс афтод -> ҳамон ҷумлаи ТАРҶУМАШУДАи «ҳанӯз акс нест».
    expect(screen.getByText(t("customerPortal.progress.photos.empty"))).toBeInTheDocument();
  });

  it("explains an empty feed instead of showing a blank page", async () => {
    installFetch({ ...SESSION, [PROGRESS_PATH]: { status: 200, body: page([]) } });
    renderPortal(<ProgressPage />);

    expect(await screen.findByText(t("customerPortal.progress.empty"))).toBeInTheDocument();
  });

  it("turns a server error into a readable sentence", async () => {
    installFetch({
      ...SESSION,
      [PROGRESS_PATH]: apiError(403, "customer_progress_not_published"),
    });
    renderPortal(<ProgressPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      t("customerPortal.errors.customer_progress_not_published")
    );
    expect(document.body.textContent).not.toContain("customer_progress_not_published");
  });
});

describe("progress feed of a single unit", () => {
  beforeEach(() => {
    resetNavigation(`/properties/${FAKE_PROPERTY_ID}/progress`);
    setTestParams({ propertyId: FAKE_PROPERTY_ID });
  });

  it("keeps the project-level update and drops another building's", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      [PROGRESS_PATH]: {
        status: 200,
        body: page([
          // Нашри сатҳи ЛОИҲА — ба ҳамаи харидорони лоиҳа тааллуқ дорад.
          fakeProgressPublication({
            id: "11111111-aaaa-2222-3333-444444444444",
            title: "Навсозии лоиҳа",
            building: { id: null, name: "", address: "" },
          }),
          // Бинои БЕГОНА — набояд намоиш дода шавад.
          fakeProgressPublication({
            id: "22222222-aaaa-2222-3333-444444444444",
            title: "Блоки Б",
            building: {
              id: "99999999-9999-9999-9999-999999999999",
              name: "Блоки Б",
              address: "",
            },
          }),
        ]),
      },
    });
    renderPortal(<PropertyProgressPage />);

    expect(
      await screen.findByRole("heading", { name: "Навсозии лоиҳа" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Блоки Б" })).not.toBeInTheDocument();
  });

  it("says nothing is published for this unit yet", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() },
      [PROGRESS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<PropertyProgressPage />);

    expect(
      await screen.findByText(t("customerPortal.progress.property.empty"))
    ).toBeInTheDocument();
  });
});

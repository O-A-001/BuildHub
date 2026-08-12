// Саҳифаи асосӣ: MRR/ARR АЙНАН сатри сервер.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import DashboardPage from "../../(platform)/dashboard/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation } from "./_harness/nextNavigation";
import { installFetch, platformSession } from "./_harness/platformFetch";
import { fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function renderDashboard(overrides = {}) {
  installFetch(
    platformSession({ dashboard: { status: 200, body: fakeDashboard(overrides) } })
  );
  return renderPlatform(
    <PlatformLayout>
      <DashboardPage />
    </PlatformLayout>
  );
}

describe("platform dashboard", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
  });

  it("prints MRR and ARR exactly as the server sent them", async () => {
    // *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
    // `41250.10` дар `parseFloat` ба `41250.099999999999` табдил меёбад ва
    // `× 12` рақами нодуруст медиҳад. Сервер аллакай плани солонаро ба 12
    // тақсим карда ва ба `Decimal(16,2)` гирд кардааст — ҳар ҳисоби клиентӣ
    // ҳисоботи платформаро бо худаш ба баҳс меорад.
    renderDashboard();

    expect(await screen.findByText(/41250\.10/)).toBeInTheDocument();
    expect(screen.getByText(/495001\.20/)).toBeInTheDocument();
    // Ҳеҷ шакли форматкардашуда («41 250,10») набояд бошад.
    expect(screen.queryByText(/41\s250,10/)).toBeNull();
  });

  it("keeps trailing zeros of the decimal string", async () => {
    // `"1000.00"` -> `Number` -> `"1000"`: сифрҳои охир гум мешаванд ва
    // рақами пул шакли ғайримолиявӣ мегирад.
    renderDashboard({ mrr: "1000.00", arr: "12000.00" });

    expect(await screen.findByText(/1000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/12000\.00/)).toBeInTheDocument();
  });

  it("shows the company and subscription counters from the server", async () => {
    renderDashboard();

    await screen.findByText(/41250\.10/);
    expect(screen.getByText("128")).toBeInTheDocument(); // ҳамаи ширкатҳо
    expect(screen.getByText("96")).toBeInTheDocument(); // фаъол
    expect(screen.getByText("7")).toBeInTheDocument(); // боздошта
    expect(screen.getByText("18")).toBeInTheDocument(); // санҷишӣ
    expect(screen.getByText("9")).toBeInTheDocument(); // ширкатҳои нав
    expect(screen.getByText("742")).toBeInTheDocument(); // корбарони фаъол
  });

  it("renders storage as a human unit, not as raw bytes", async () => {
    renderDashboard({ storage_bytes: 3_221_225_472 });

    await screen.findByText(/41250\.10/);
    // 3 ГБ. `storage_bytes` `IntegerField` аст — ин ягона майдонест, ки
    // табдили ададӣ дар он бехатар мебошад.
    expect(screen.getByText(`3,0 ${tg("platform.unit.gb")}`)).toBeInTheDocument();
    expect(screen.queryByText("3221225472")).toBeNull();
  });

  it("states that the revenue figures come from the server", async () => {
    renderDashboard();

    await screen.findByText(/41250\.10/);
    expect(
      screen.getByText(tg("platform.dashboard.revenue.serverComputed"))
    ).toBeInTheDocument();
  });
});

// Тестҳои диалогҳои платформаи SaaS.
//
// Талаботи асосии Phase 11: бекор кардани обуна БЕ САБАБ имконнопазир аст —
// backend сабабро дар `SubscriptionEvent.reason` нигоҳ медорад ва ҳисоботи
// churn маҳз аз он сохта мешавад. Тугмаи бе сабаб журнали холии бефоида
// месохт.

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { SaasConfirmDialog, SaasVersionConflictDialog } from "../dialogs";
import { apiError } from "./_support";

const t = (key: string): string => translate("tg", key);

describe("SaasConfirmDialog", () => {
  it("бе сабаб тугмаи тасдиқ БАСТА аст", () => {
    renderWithLocale(
      <SaasConfirmDialog
        open
        title={t("saas.subscription.cancelTitle")}
        message={t("saas.subscription.cancelHint")}
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    );

    expect(screen.getByRole("button", { name: t("saas.common.action.confirm") })).toBeDisabled();
    // Амали бебозгашт огоҳии ошкоро дорад.
    expect(screen.getByText(t("saas.common.confirmIrreversible"))).toBeInTheDocument();
  });

  it("бо сабаб тасдиқ мешавад ва матни БУРИДАШУДА мефиристад", async () => {
    const onConfirm = vi.fn();
    renderWithLocale(
      <SaasConfirmDialog
        open
        title={t("saas.subscription.cancelTitle")}
        reasonLabel={t("saas.subscription.cancelReason")}
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />
    );

    await userEvent.type(screen.getByLabelText(/Сабаби бекоркунӣ/), "  Гузариш ба план дигар  ");
    await userEvent.click(screen.getByRole("button", { name: t("saas.common.action.confirm") }));

    expect(onConfirm).toHaveBeenCalledWith("Гузариш ба план дигар");
  });

  it("сабаби ихтиёрӣ тугмаро намебандад", () => {
    renderWithLocale(
      <SaasConfirmDialog
        open
        title={t("saas.subscription.cancelTitle")}
        reasonRequired={false}
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    );

    expect(screen.getByRole("button", { name: t("saas.common.action.confirm") })).toBeEnabled();
  });
});

describe("SaasVersionConflictDialog", () => {
  it("барои хатои ғайри `stale` умуман render намешавад", () => {
    renderWithLocale(
      <SaasVersionConflictDialog
        error={apiError(409, "plan_limit_reached")}
        onReload={() => undefined}
        onDismiss={() => undefined}
      />
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("ҳарду коди `stale` диалогро мекушоянд", () => {
    const { unmount } = renderWithLocale(
      <SaasVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={() => undefined}
        onDismiss={() => undefined}
      />
    );
    expect(screen.getByText(t("saas.common.conflictTitle"))).toBeInTheDocument();
    unmount();

    renderWithLocale(
      <SaasVersionConflictDialog
        error={apiError(409, "saas_stale_version")}
        onReload={() => undefined}
        onDismiss={() => undefined}
      />
    );
    expect(screen.getByText(t("saas.common.conflictTitle"))).toBeInTheDocument();
  });

  it("`request_id`-и серверро НИШОН медиҳад", () => {
    renderWithLocale(
      <SaasVersionConflictDialog
        error={apiError(409, "saas_stale_version", { requestId: "req-77" })}
        onReload={() => undefined}
        onDismiss={() => undefined}
      />
    );
    expect(screen.getByText("req-77")).toBeInTheDocument();
  });

  it("«маҷбуран нигоҳ доштан» вуҷуд надорад — ягона роҳ аз нав хондан аст", async () => {
    const onReload = vi.fn();
    renderWithLocale(
      <SaasVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={onReload}
        onDismiss={() => undefined}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("saas.common.action.reload") }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});

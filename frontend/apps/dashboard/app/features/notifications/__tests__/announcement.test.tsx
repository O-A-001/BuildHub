// Саҳифаи ЭЪЛОН БА ХАРИДОРОН (Phase 16).
//
// Ин тест ба ЧОР савол ҷавоб медиҳад — маҳз ҳамонҳое, ки бе онҳо саҳифа
// метавонист ваъдаи дурӯғ диҳад:
//
//   1. оё фиристодан бе пешнамоиш ва бо плани КӮҲНА баста аст?
//   2. оё калиди идемпотентӣ ҳамроҳи дархост меравад ва дар клики дукарата
//      ҲАМОН мемонад?
//   3. оё саҳифа рӯйхати нақшҳоро ТАХМИН намекунад ва онро танҳо аз ҷавоби
//      сервер мегирад?
//   4. оё канали `is_demo` ошкоро «ба гиранда намерасад» тамға мегирад?

import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { AnnouncementView } from "../views/announcement-view";
import {
  announcementSendGate,
  announcementSignature,
  announcementStep,
  bulkOutcomeLabelKey,
} from "../shared/bulk";
import { NOTIFICATION_PERMISSIONS } from "../shared/constants";
import {
  apiError,
  makeBuilding,
  makeBulkPlan,
  makeBulkResult,
  makeNotificationsAuth,
  makeProject,
  makeResolvedRegistry,
  paginated,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

afterEach(() => {
  auth.state = null;
});

interface SetupOptions {
  permissions?: readonly string[];
  plan?: () => Promise<ReturnType<typeof makeBulkPlan>>;
  execute?: (
    planId: string,
    key: string,
  ) => Promise<ReturnType<typeof makeBulkResult>>;
  discoverChoices?: () => Promise<{ roles: string[]; link_statuses: string[] }>;
}

function setup(options: SetupOptions = {}) {
  const {
    permissions = [NOTIFICATION_PERMISSIONS.sendBulk],
    plan = async () => makeBulkPlan(),
    execute = async () => makeBulkResult(),
    discoverChoices = async () => ({ roles: [], link_statuses: [] }),
  } = options;

  auth.state = makeNotificationsAuth({
    permissions,
    notifications: {
      channels: async () => makeResolvedRegistry(),
      bulk: { plan, execute, discoverChoices },
    },
    scope: {
      projects: async () => paginated([makeProject()]),
      buildings: async () => paginated([makeBuilding()]),
      units: async () => paginated([]),
    },
  });
  return renderWithLocale(<AnnouncementView />);
}

/** Лоиҳаро интихоб мекунад — ҳамон коре, ки корбар дар қадами 1 мекунад. */
async function chooseProject(): Promise<void> {
  const select = await screen.findByTestId("bulk-scope-project");
  await waitFor(() =>
    expect(select.querySelectorAll("option")).toHaveLength(2),
  );
  fireEvent.change(select, { target: { value: "prj-1" } });
}

// =============================================================================
// 1. Мантиқи СОФ
// =============================================================================

describe("эълони оммавӣ · мантиқи соф", () => {
  it("плани ба доираи КӮҲНА тааллуқдошта саҳифаро ба қадами пешнамоиш бармегардонад", () => {
    // Маҳз ин ҳастаи хатари саҳифа аст: `plan_id` доираро дар ХУДАШ дорад ва
    // сервер онро аз нав намепурсад — тугмаи кушода партияро ба лоиҳаи КӮҲНА
    // мефиристод, дар ҳоле ки экран лоиҳаи навро нишон медод.
    const base = { hasScope: true, hasPlan: true, hasResult: false };
    expect(announcementStep({ ...base, planIsCurrent: true })).toBe("confirm");
    expect(announcementStep({ ...base, planIsCurrent: false })).toBe("preview");
    expect(
      announcementStep({ ...base, hasScope: false, planIsCurrent: true }),
    ).toBe("scope");
    expect(
      announcementStep({ ...base, planIsCurrent: true, hasResult: true }),
    ).toBe("result");
  });

  it("имзо ба ТАРТИБИ интихоб вобаста нест, вале ба ҲАР майдон вобаста аст", () => {
    const scope = { project: "p1" };
    expect(announcementSignature(scope, ["b", "a"], undefined)).toBe(
      announcementSignature(scope, ["a", "b"], undefined),
    );
    // `undefined` («пешфарзи сервер») ва рӯйхати ошкор ду ҳолати ГУНОГУНанд.
    expect(announcementSignature(scope, undefined, undefined)).not.toBe(
      announcementSignature(scope, ["a"], undefined),
    );
    expect(announcementSignature(scope, undefined, undefined)).not.toBe(
      announcementSignature({ project: "p2" }, undefined, undefined),
    );
  });

  it("ҳар шохаи «не»-и тугмаи фиристодан САБАБИ ҶУДО дорад", () => {
    // §28: тугмаи хокистарии бесабаб ба корбар ҳеҷ чиз намегӯяд.
    const base = {
      canSend: true,
      willSend: 5,
      confirmed: true,
      busy: false,
    } as const;
    const reasons = [
      announcementSendGate({ ...base, canSend: false, step: "confirm" })
        .reasonKey,
      announcementSendGate({ ...base, step: "scope" }).reasonKey,
      announcementSendGate({ ...base, step: "preview" }).reasonKey,
      announcementSendGate({ ...base, step: "confirm", willSend: 0 }).reasonKey,
      announcementSendGate({ ...base, step: "confirm", confirmed: false })
        .reasonKey,
      announcementSendGate({ ...base, step: "confirm", busy: true }).reasonKey,
    ];
    expect(new Set(reasons).size).toBe(reasons.length);
    expect(reasons.filter((key) => t(key) === key)).toEqual([]);
    expect(announcementSendGate({ ...base, step: "confirm" })).toEqual({
      enabled: true,
      reasonKey: "",
    });
  });

  it("коди натиҷаи НОШИНОС ба «номаълум» меафтад, на ба сатри хом", () => {
    expect(bulkOutcomeLabelKey("allowed")).toBe(
      "notifications.bulk.outcome.allowed",
    );
    expect(bulkOutcomeLabelKey("blocked_by_new_rule")).toBe(
      "notifications.bulk.outcome.unknown",
    );
  });
});

// =============================================================================
// 2. Гейти иҷозат
// =============================================================================

describe("эълони оммавӣ · гейт", () => {
  it("бе `message.send_bulk` саҳифа сабаби ОШКОР ва коди иҷозатро менависад", async () => {
    setup({ permissions: [NOTIFICATION_PERMISSIONS.view] });
    // Матн ДУ ҷо меояд ва ин қасдан: як бор ҳамчун ҳолати хатои саҳифа ва як
    // бор ҳамчун сабаби бастагии тугма. Корбар набояд поён равад, то бифаҳмад,
    // чаро тугма кор намекунад.
    expect(
      (await screen.findAllByText(t("notifications.bulk.permissionRequired")))
        .length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByText(NOTIFICATION_PERMISSIONS.sendBulk).length,
    ).toBeGreaterThan(0);
    // Тугма кушода намемонад — вагарна корбар танҳо ба 403 мерасид.
    expect(screen.getByTestId("bulk-send")).toBeDisabled();
  });
});

// =============================================================================
// 3. Пешнамоиш → тасдиқ → иҷро
// =============================================================================

describe("эълони оммавӣ · роҳи пурра", () => {
  it("бе доира пешнамоиш баста аст ва сабаб навишта мешавад", async () => {
    setup();
    await screen.findByTestId("bulk-scope-project");
    expect(screen.getByTestId("bulk-preview")).toBeDisabled();
    // Ҳамон қоида: сабаб ҳам дар бахши доира ва ҳам дар назди тугма.
    expect(
      screen.getAllByText(t("notifications.bulk.scope.required")).length,
    ).toBe(2);
  });

  it("пешнамоиш рақамҳои СЕРВЕРро нишон медиҳад ва ҳеҷ «фиристода шуд» намегӯяд", async () => {
    const plan = vi.fn(async () => makeBulkPlan());
    setup({ plan });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));

    await waitFor(() => expect(plan).toHaveBeenCalledTimes(1));
    // `will_send` = `allowed + deferred` ва он аз ҶАВОБ меояд, на аз ҷамъи
    // маҳаллӣ: сатри ба таъхир афтода РАД нашудааст.
    expect((await screen.findByTestId("bulk-will-send")).textContent).toContain(
      "10",
    );
    expect(screen.getByTestId("bulk-plan-id").textContent).toBe("plan-1");
    // Ҷумлаи ҳақиқат дар ҳарду ҷо: сатр ≠ мактуби расида.
    expect(
      screen.getAllByText(t("notifications.bulk.delivery.noGuarantee")).length,
    ).toBeGreaterThan(0);
  });

  it("тағйири доира пас аз пешнамоиш тугмаро МЕБАНДАД ва ошкоро огоҳ мекунад", async () => {
    setup();
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    await screen.findByTestId("bulk-plan-id");

    fireEvent.click(screen.getByTestId("bulk-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-send")).not.toBeDisabled(),
    );

    // Доира иваз шуд — план кӯҳна аст.
    fireEvent.change(screen.getByTestId("bulk-scope-building"), {
      target: { value: "bld-1" },
    });
    expect(await screen.findByTestId("bulk-plan-stale")).toBeTruthy();
    expect(screen.getByTestId("bulk-send")).toBeDisabled();
    expect(screen.getByTestId("bulk-send-reason")).toHaveAttribute(
      "data-reason",
      "notifications.bulk.confirm.needPlan",
    );
  });

  it("иҷро калиди идемпотентӣ мефиристад ва он ба `plan_id` баста аст", async () => {
    const keys: string[] = [];
    const execute = vi.fn(async (_planId: string, key: string) => {
      keys.push(key);
      return makeBulkResult();
    });
    setup({ execute });

    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    await screen.findByTestId("bulk-plan-id");
    fireEvent.click(screen.getByTestId("bulk-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-send")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByTestId("bulk-send"));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));

    expect(execute.mock.calls[0]?.[0]).toBe("plan-1");
    expect(keys[0]).toBeTruthy();
    expect(
      (await screen.findByTestId("bulk-result-created")).textContent,
    ).toContain("10");
  });

  it("клики дукарата партияро такрор НАМЕКУНАД", async () => {
    // Ду ҳимоя якҷоя: қулфи `useNotificationMutation` дархости дуюмро умуман
    // намегузорад, ва ҳатто агар мегузошт, калид ҳамон мемонд ва сервер
    // ҷавоби аввалро такрор мекард.
    // `let resolve … | null = null` ин ҷо кор намекунад: TypeScript
    // азнавтаъинкуниро ДОХИЛИ callback пайгирӣ намекунад ва дар ҷои даъват
    // навъро то `null` танг мекунад — `resolve?.()` ба `never` табдил меёбад.
    // Изҳори таъиноти қатъӣ (`!`) тангшавиро умуман бекор мекунад.
    let resolve!: (value: ReturnType<typeof makeBulkResult>) => void;
    const pending = new Promise<ReturnType<typeof makeBulkResult>>((done) => {
      resolve = done;
    });
    const execute = vi.fn(() => pending);
    setup({ execute });

    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    await screen.findByTestId("bulk-plan-id");
    fireEvent.click(screen.getByTestId("bulk-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-send")).not.toBeDisabled(),
    );

    const button = screen.getByTestId("bulk-send");
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    resolve(makeBulkResult());
  });

  it("`already_executed` ҳамчун «аллакай фиристода шуд» нишон дода мешавад", async () => {
    // Бе ин баннер корбар рақами такрориро ҳамчун партияи ДУЮМ мехонд.
    setup({ execute: async () => makeBulkResult({ already_executed: true }) });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    await screen.findByTestId("bulk-plan-id");
    fireEvent.click(screen.getByTestId("bulk-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("bulk-send")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByTestId("bulk-send"));
    expect(await screen.findByTestId("bulk-already-executed")).toBeTruthy();
  });

  it("плани бе гиранда тугмаро мебандад — «фиристодам ва ҳеҷ чиз нашуд» манъ аст", async () => {
    setup({
      plan: async () =>
        makeBulkPlan({ total: 0, allowed: 0, deferred: 0, sample: [] }),
    });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    await screen.findByTestId("bulk-plan-id");
    expect(
      screen.getByText(t("notifications.bulk.preview.empty")),
    ).toBeTruthy();
    expect(screen.getByTestId("bulk-send-reason")).toHaveAttribute(
      "data-reason",
      "notifications.bulk.confirm.nothingToSend",
    );
  });

  it("хатои сервер бо `request_id` нишон дода мешавад ва саҳифа намепарад", async () => {
    setup({
      plan: async () => {
        throw apiError(422, "message_bulk_limit_exceeded", {
          details: { limit: 5000, requested: 9000, scope: "per_request" },
          requestId: "req-bulk-1",
        });
      },
    });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-preview"));
    expect(
      await screen.findByText(
        t("notifications.errors.message_bulk_limit_exceeded"),
      ),
    ).toBeTruthy();
    expect(screen.getByText(/req-bulk-1/)).toBeTruthy();
  });
});

// =============================================================================
// 4. Филтрҳо — ҳеҷ матритсаи тахминӣ
// =============================================================================

describe("эълони оммавӣ · филтрҳо", () => {
  it("то ҷавоби сервер ҳеҷ рӯйхати нақш нишон дода намешавад", async () => {
    setup();
    await chooseProject();
    expect(screen.queryByTestId("bulk-choices-roles")).toBeNull();
    expect(
      screen.getByText(t("notifications.bulk.filters.serverDefault")),
    ).toBeTruthy();
  });

  it("рӯйхат маҳз аз ҷавоби сервер сохта мешавад ва қиматҳо АЙНАН нишон дода мешаванд", async () => {
    const discoverChoices = vi.fn(async () => ({
      roles: ["buyer", "co_buyer"],
      link_statuses: ["active"],
    }));
    setup({ discoverChoices });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-discover"));

    await waitFor(() => expect(discoverChoices).toHaveBeenCalledTimes(1));
    const box = await screen.findByTestId("bulk-choices-roles");
    // Қимат ҳамон сатри СЕРВЕР аст: тарҷумаи дастӣ манбаи дуюми ҳақиқат месохт.
    expect(box.textContent).toContain("co_buyer");
    expect(
      screen.getByTestId("bulk-choices-link_statuses").textContent,
    ).toContain("active");
  });

  it("агар сервер рӯйхатро надиҳад, саҳифа инро ОШКОРО менависад", async () => {
    setup({ discoverChoices: async () => ({ roles: [], link_statuses: [] }) });
    await chooseProject();
    fireEvent.click(screen.getByTestId("bulk-discover"));
    expect(
      await screen.findByText(t("notifications.bulk.filters.unknown")),
    ).toBeTruthy();
    expect(screen.queryByTestId("bulk-choices-roles")).toBeNull();
  });
});

// =============================================================================
// 5. Ҳақиқат дар бораи таҳвил
// =============================================================================

describe("эълони оммавӣ · каналҳо", () => {
  it("канали НАМОИШӢ ошкоро «ба гиранда намерасад» мегӯяд", async () => {
    // `makeResolvedRegistry` маҳз ҳамон насбро месозад, ки `channels.py` дар
    // dev месозад: email кор мекунад, SMS `ConsoleSmsAdapter` аст.
    setup();
    const sms = await screen.findByTestId("bulk-channel-reason-sms");
    expect(sms.textContent).toBe(t("notifications.bulk.delivery.demo"));
    expect(screen.queryByTestId("bulk-channel-reason-email")).toBeNull();
  });

  it("реестри НОТАСДИҚ ҳамчун «намедонем» нишон дода мешавад, на «кор мекунад»", async () => {
    auth.state = makeNotificationsAuth({
      permissions: [NOTIFICATION_PERMISSIONS.sendBulk],
      notifications: {
        bulk: {
          plan: async () => makeBulkPlan(),
          execute: async () => makeBulkResult(),
          discoverChoices: async () => ({ roles: [], link_statuses: [] }),
        },
      },
      scope: {
        projects: async () => paginated([makeProject()]),
        buildings: async () => paginated([makeBuilding()]),
        units: async () => paginated([]),
      },
    });
    renderWithLocale(<AnnouncementView />);
    expect(await screen.findByTestId("bulk-registry-unknown")).toBeTruthy();
    expect(screen.getByTestId("bulk-channel-reason-email").textContent).toBe(
      t("notifications.bulk.delivery.unknown"),
    );
  });
});

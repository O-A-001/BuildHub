// Профил ва танзимот: тағйири забон ва каналҳои огоҳинома.
//
// Тести асосӣ — «забон воқеан кор мекунад»: дархост ба `/portal/me/` бо
// маҳз ҳамон майдоне меравад, ки тағйир ёфтааст (баданҳои холӣ 400 мегиранд),
// ва интерфейс баъди ҷавоби МУВАФФАҚ забонро иваз мекунад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import ProfilePage from "../../(portal)/profile/page";
import SettingsPage from "../../(portal)/settings/page";
import { resetNavigation } from "./_harness/nextNavigation";
import {
  apiError,
  installFetch,
  type FakeReply,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/portalFetch";
import { fakeMe, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/**
 * Сервери намунавӣ, ки ҳолати худро НИГОҲ МЕДОРАД: `PATCH` забонро иваз
 * мекунад ва `GET`-и баъдӣ ҳамон қимати навро бармегардонад — маҳз ҳамон
 * рафтори `PortalMeView`.
 */
function statefulSession(): Record<string, FakeReply | ((body: unknown) => FakeReply)> {
  const profile = fakeMe();
  return {
    "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
    "/portal/me/": (body: unknown) => {
      if (body !== undefined && body !== null && typeof body === "object") {
        Object.assign(profile, body as Record<string, unknown>);
        const patch = body as Record<string, unknown>;
        for (const key of ["channel_in_app", "channel_email", "channel_sms"]) {
          if (key in patch) {
            (profile.notifications as unknown as Record<string, unknown>)[key] = patch[key];
            delete (profile as unknown as Record<string, unknown>)[key];
          }
        }
      }
      return { status: 200, body: { ...profile } };
    },
  };
}

// =============================================================================
// Phase 16 — реестри канал ҳамчун ЖАВОБИ СЕРВЕР, на рӯйхати собит
// =============================================================================

/** Як сатри `GET /portal/channels/` (`PortalChannelSerializer`). */
function channelRow(
  code: string,
  { available, demo }: { available: boolean; demo: boolean }
): Record<string, unknown> {
  return {
    code,
    name_key: `notifications.channel.${code}.name`,
    is_available: available,
    is_demo: demo,
    // `provider_hint` ҚАСДАН НЕСТ: сарҳади муштарӣ онро намефиристад ва
    // fixture бояд ҳамон шакли ВОҚЕиро дошта бошад — вагарна тести «сир
    // намебарояд» маънои худро гум мекунад.
  };
}

/** Насби БЕ провайдер: почта ва SMS ба журнал менависанд. */
const DEMO_CHANNELS = [
  channelRow("in_app", { available: true, demo: false }),
  channelRow("email", { available: false, demo: true }),
  channelRow("sms", { available: false, demo: true }),
];

/** Насби бо почтаи ВОҚЕӢ (SMTP) — маҳз ҳолате, ки мавҷи ҳамзамон меорад. */
const EMAIL_LIVE_CHANNELS = [
  channelRow("in_app", { available: true, demo: false }),
  channelRow("email", { available: true, demo: false }),
  channelRow("sms", { available: false, demo: true }),
];

function withChannels(rows: readonly Record<string, unknown>[]): FakeRoutes {
  return { ...statefulSession(), "/portal/channels/": { status: 200, body: rows } };
}

describe("profile page", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation("/profile");
  });

  it("shows the customer number, name and apartment count", async () => {
    installFetch(statefulSession());
    renderPortal(<ProfilePage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.profile.title"), level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByText("CUS-000001")).toBeInTheDocument();
    expect(screen.getByText("Азиз Раҳимов")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("keeps the save button off until something actually changes", async () => {
    installFetch(statefulSession());
    renderPortal(<ProfilePage />);

    expect(
      await screen.findByRole("button", { name: t("customerPortal.profile.save") })
    ).toBeDisabled();
  });

  it("changes the language: PATCH /portal/me/ then the interface follows", async () => {
    http = installFetch(statefulSession());
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const select = await screen.findByLabelText(t("customerPortal.profile.language"));
    await user.selectOptions(select, "ru");
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    const patch = await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call).toBeDefined();
      return call;
    });
    // ТАНҲО майдони тағйирёфта меравад — бадани холӣ ё пурра 400 мегирифт.
    expect(patch?.body).toEqual({ preferred_language: "ru" });

    // Интерфейс акнун русист.
    expect(
      await screen.findByRole("heading", {
        name: translate("ru", "customerPortal.profile.title"),
        level: 1,
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByText(translate("ru", "customerPortal.profile.saved"))
    ).toBeInTheDocument();
  });

  it("sends only the notification channel that the customer switched", async () => {
    http = installFetch(statefulSession());
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    // Ягона канали ВОҚЕАН кории портал — in-app: `apps/portal/notifications.py`
    // маҳз ҳаминро месозад ва харидор онро дар зангӯла мебинад.
    const inApp = await screen.findByLabelText(t("customerPortal.profile.notifications.inApp"));
    await user.click(inApp);
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call?.body).toEqual({ channel_in_app: false });
    });
  });

  // ===========================================================================
  // Phase 16 — ҳолати канал аз РЕЕСТР меояд, на аз рӯйхати собит
  // ===========================================================================
  //
  // *** ЧАРО ДУ ТЕСТИ БАРЪАКС ***
  // Phase 14 ҳарду қуттиро сахт ғайрифаъол кард ва зери онҳо матни СОБИТи
  // «ҳолат маълум нест» гузошт. Он вақт ин рост буд, вале ҳеҷ тест намедид, ки
  // рӯзи васл шудани канали ВОҚЕИИ почта ҳамон ҷумла ба дурӯғ табдил меёбад.
  // Ҷуфти тестҳои поён маҳз ҳамин холигоҳро мебандад: як тест ҳолати
  // намоиширо месанҷад, дигаре ҳолати корӣ. Рӯйхати собит НАМЕТАВОНАД ҳарду
  // -ро якбора сабз кунад.

  it("disables a DEMO channel and says exactly why (§28)", async () => {
    installFetch(withChannels(DEMO_CHANNELS));
    renderPortal(<ProfilePage />);

    for (const code of ["email", "sms"]) {
      const box = await screen.findByLabelText(
        t(`customerPortal.profile.notifications.${code === "email" ? "email" : "sms"}`)
      );
      expect(box).toBeDisabled();
      // Ҳатто агар дар база `true` бошад (fixture маҳз `channel_email: true`
      // дорад) — қуттӣ ХОМӮШ аст: он ба саволи «оё ман паём мегирам?» ҷавоб
      // медиҳад, на «дар ҷадвал чӣ навишта шудааст».
      expect(box).not.toBeChecked();

      const reason = screen.getByTestId(`portal-channel-reason-${code}`);
      expect(reason).toHaveTextContent(t("notifications.channels.demo"));
      expect(reason).toHaveTextContent(t("notifications.channels.demoHint"));
      // Сабаби ХАТО дигар намебарояд: сервер ҷавоб дод, яъне ҳолат МАЪЛУМ аст.
      expect(reason).not.toHaveTextContent(t("notifications.channels.unknownHint"));
      expect(box).toHaveAttribute("aria-describedby", reason.id);
    }

    expect(screen.getByLabelText(t("customerPortal.profile.notifications.inApp"))).toBeEnabled();
  });

  it("ENABLES a channel that the installation really delivers", async () => {
    http = installFetch(withChannels(EMAIL_LIVE_CHANNELS));
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const email = await screen.findByLabelText(t("customerPortal.profile.notifications.email"));
    expect(email).toBeEnabled();
    // Профили намунавӣ `channel_email: true` дорад — ва акнун ин қимат
    // МАЪНО дорад, бинобар ин қуттӣ онро нишон медиҳад.
    expect(email).toBeChecked();
    // Ҳеҷ сабаб зери қуттии корӣ намемонад.
    expect(screen.queryByTestId("portal-channel-reason-email")).not.toBeInTheDocument();
    // SMS ҳамоно намоишӣ аст — реестр ҳар каналро ҶУДО ҳисоб мекунад.
    expect(screen.getByLabelText(t("customerPortal.profile.notifications.sms"))).toBeDisabled();

    await user.click(email);
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call?.body).toEqual({ channel_email: false });
    });
  });

  it("never sends a channel the installation cannot deliver", async () => {
    http = installFetch(withChannels(DEMO_CHANNELS));
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const select = await screen.findByLabelText(t("customerPortal.profile.language"));
    await user.selectOptions(select, "ru");
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call).toBeDefined();
      // Фиристодани қимати бетағйир танҳо як навишти бемаънӣ дар журнали аудит
      // мегузошт ва ба сервер мегуфт, ки харидор чизе интихоб кардааст.
      expect(call?.body).not.toHaveProperty("channel_email");
      expect(call?.body).not.toHaveProperty("channel_sms");
    });
  });

  it("stays fail-closed when the channel registry never answers", async () => {
    // Роҳи `/portal/channels/` эълон нашудааст -> `installFetch` 404 медиҳад
    // ва `channels.list()` ба реестри fallback меафтад.
    installFetch(statefulSession());
    renderPortal(<ProfilePage />);

    for (const code of ["email", "sms"]) {
      const box = await screen.findByLabelText(
        t(`customerPortal.profile.notifications.${code}`)
      );
      // Тахмини ХУШБИНОНА маҳз ҳамон ваъдаи дурӯғест, ки ин экран мебандад.
      expect(box).toBeDisabled();
      expect(screen.getByTestId(`portal-channel-reason-${code}`)).toHaveTextContent(
        t("notifications.channels.unknownHint")
      );
    }
    // `in_app` истисно аст ва ин тахмин НЕСТ: худи ҳамин кабинет далели кор
    // кардани он мебошад.
    expect(screen.getByLabelText(t("customerPortal.profile.notifications.inApp"))).toBeEnabled();
  });

  it("asks for the channel registry once, without polling", async () => {
    http = installFetch(withChannels(DEMO_CHANNELS));
    renderPortal(<ProfilePage />);

    await screen.findByLabelText(t("customerPortal.profile.notifications.email"));
    expect(
      http.calls.filter((call) => call.url.endsWith("/portal/channels/"))
    ).toHaveLength(1);
  });

  // ===========================================================================
  // Phase 16 — ҷуфти «in-app не, почта ҳа»
  // ===========================================================================
  //
  // Бо почтаи ВОҚЕӢ ин ҷуфт аз UI дастрас мешавад. Backend акнун онро воқеан
  // иҷро мекунад (`Notification.hidden_in_app`: сатр ҳамчун лангари таҳвил
  // мемонад, вале аз рӯйхати кабинет берун), бинобар ин саҳифа онро БОЗ
  // НАМЕДОРАД. Вале натиҷа барои харидор ғайричашмдошт мемонад — фардо ӯ
  // ҳамин кабинетро мекушояд ва рӯйхати холиро мебинад. Ҷумлаи огоҳӣ маҳз
  // ҳамон холигоҳро мепӯшонад.
  it("warns that nothing will show up in the portal when in-app is off", async () => {
    installFetch(withChannels(EMAIL_LIVE_CHANNELS));
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const inApp = await screen.findByLabelText(t("customerPortal.profile.notifications.inApp"));
    // Ҳарду канал фаъоланд — ҳеҷ огоҳӣ лозим нест.
    expect(screen.queryByTestId("portal-in-app-off-hint")).toBeNull();

    await user.click(inApp);

    const hint = await screen.findByTestId("portal-in-app-off-hint");
    expect(hint).toHaveTextContent(t("customerPortal.profile.notifications.inAppOffHint"));
    // Интихоб БОЗ ДОШТА намешавад: тугмаи нигоҳдорӣ кор мекунад.
    expect(screen.getByRole("button", { name: t("customerPortal.profile.save") })).toBeEnabled();

    // Баргардонидани қуттӣ огоҳиро мебарорад — ҷумла ҲОЛАТ аст, на хато.
    await user.click(inApp);
    await waitFor(() => {
      expect(screen.queryByTestId("portal-in-app-off-hint")).toBeNull();
    });
  });

  it("stays silent when every channel is off — that is a different state", async () => {
    // Ҳеҷ канал = backend умуман ҳеҷ сатр намесозад. Ҳамон ҷумлаи «хабарҳо
    // танҳо ба каналҳои интихобкардаи шумо мераванд» ин ҷо дурӯғ мебуд.
    installFetch(withChannels(EMAIL_LIVE_CHANNELS));
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const inApp = await screen.findByLabelText(t("customerPortal.profile.notifications.inApp"));
    const email = screen.getByLabelText(t("customerPortal.profile.notifications.email"));
    await user.click(inApp);
    await user.click(email);

    await waitFor(() => {
      expect(screen.queryByTestId("portal-in-app-off-hint")).toBeNull();
    });
  });

  it("translates a backend failure instead of showing the raw code", async () => {
    const session = statefulSession();
    http = installFetch({
      ...session,
      "/portal/me/": (body: unknown) => {
        if (body === undefined) return { status: 200, body: fakeMe() };
        return apiError(409, "customer_stale_version");
      },
    });
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const select = await screen.findByLabelText(t("customerPortal.profile.language"));
    await user.selectOptions(select, "en");
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_stale_version"));
    expect(alert.textContent).not.toContain("customer_stale_version");
    // Забони интерфейс НАМЕҶАҲАД, вақте ки сервер рад кард.
    expect(
      screen.getByRole("heading", { name: t("customerPortal.profile.title"), level: 1 })
    ).toBeInTheDocument();
  });
});

describe("settings page", () => {
  beforeEach(() => {
    resetNavigation("/settings");
  });

  it("reuses the same form under its own heading", async () => {
    installFetch(statefulSession());
    renderPortal(<SettingsPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.settings.title"), level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t("customerPortal.profile.language"))).toBeInTheDocument();
    // *** ЧАРО НОМ АЗ ЛУҒАТИ ПОРТАЛ МЕОЯД, НА АЗ `name_key`-и СЕРВЕР ***
    // Сервер `notifications.channel.email.name` мефиристад ва он барои
    // кабинети КОРМАНД дуруст аст («Почтаи электронӣ»). Хонандаи ин саҳифа
    // корманд нест: «Ба почтаи электронӣ» ҳамон мафҳумро бо забони рӯзмарра
    // мегӯяд. Барои коди НОШИНОС ҳамон `name_key`-и сервер мемонад — ниг.
    // `PORTAL_LABEL_KEY` дар `ProfileSettings.tsx`.
    expect(
      screen.getByLabelText(t("customerPortal.profile.notifications.email"))
    ).toBeInTheDocument();
  });
});

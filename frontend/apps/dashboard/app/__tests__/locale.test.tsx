// Забони интерфейс ва профили корбар.
//
// СЕ КАМБУДИИ ВОҚЕӢ, ки ин файл мебандад:
//
//   1. НАВИШТ. `setLocale` танҳо `localStorage["bh.locale"]`-ро менавишт —
//      сервер интихоби корбарро ҳеҷ гоҳ намедид, ва ҳар мактуб/огоҳиномаи
//      берун аз ин браузер бо забони лаҳзаи САБТИ НОМ мерафт.
//   2. ХАТОИ ХОМӮШ. Навишти ноком набояд бесадо гум шавад: интерфейс ба забони
//      нав аст, вале сервер ҳамоно забони кӯҳнаро медонад — ва корбар инро
//      танҳо пас аз як мактуби нофаҳмо мефаҳмид.
//   3. ДАСТГОҲИ УМУМӢ. Дар як браузер чанд нафар кор мекунанд. Пас аз вуруди
//      НАВ забон бояд аз ПРОФИЛ ояд, на аз анбори корбари пешин.
//
// *** ЧАРО ИНТИХОБКУНАНДАИ ТЕСТӢ, НА ҚАБАТИ `(protected)` ***
// Қабати умумӣ навигатсия, иҷозатҳо, зангӯла, realtime ва даҳҳо дархостро
// меорад — тест ба ҷои забон онҳоро месанҷид. Интихобкунандаи ин ҷо ДАҚИҚАН
// ҳамон коре мекунад, ки қабати воқеӣ мекунад: `useLocale().setLocale(code)`.
// Маҳз ҳамин ЯГОНА нуқтаи навишт аст — ҳарду интихобкунандаи маҳсулот
// (`(protected)/layout.tsx` ва `/field/more`) аз он мегузаранд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { MeResponse } from "@buildhub/types";
import { LOCALES, translate, type Locale } from "@buildhub/i18n";
import { renderWithLocale } from "../components/__tests__/_harness/render";
import { makeAuthState } from "../components/__tests__/_harness/stubs";
import { LocaleProfileSync, useLocale } from "../locale";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const STORAGE_KEY = "bh.locale";

/** Ҳамон разметкае, ки қабати умумии `(protected)` дорад. */
function LanguageSwitcher(): React.ReactElement {
  const { locale, setLocale, t } = useLocale();
  return (
    <div>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={code === locale}
          onClick={() => setLocale(code)}
        >
          {t(`locale.${code}`)}
        </button>
      ))}
      {/* Матни ВОҚЕИИ тарҷумашуда: исботи он ки забон дар амал иваз шуд. */}
      <p>{t("common.save")}</p>
    </div>
  );
}

function makeMe(language: Locale, userId = "user-1"): MeResponse {
  return {
    user: {
      id: userId,
      email: "owner@example.com",
      phone: "",
      first_name: "",
      last_name: "",
      full_name: "",
      preferred_language: language,
      timezone: "Asia/Dushanbe",
      is_active: true,
    },
    current_company_id: "company-1",
    permissions: [],
    companies: [],
  };
}

interface Setup {
  updateMyPreferences: ReturnType<typeof vi.fn>;
}

function setup(options: { me?: MeResponse | null; fails?: boolean } = {}): Setup {
  const { me = makeMe("tg"), fails = false } = options;
  const updateMyPreferences = vi.fn(async (body: { preferred_language: Locale }) => {
    if (fails) throw new Error("network is down");
    return { user: { ...makeMe(body.preferred_language).user } };
  });
  auth.state = { ...makeAuthState({ client: { updateMyPreferences } }), me };
  return { updateMyPreferences };
}

beforeEach(() => {
  auth.state = null;
  window.localStorage.clear();
});

describe("забони интерфейс ва профил", () => {
  it("интихоби забонро ба ПРОФИЛ менависад, на танҳо ба localStorage", async () => {
    const { updateMyPreferences } = setup();
    const user = userEvent.setup();
    renderWithLocale(
      <>
        <LocaleProfileSync />
        <LanguageSwitcher />
      </>,
      { locale: "tg" }
    );

    await user.click(screen.getByRole("button", { name: translate("tg", "locale.ru") }));

    await waitFor(() =>
      expect(updateMyPreferences).toHaveBeenCalledWith({ preferred_language: "ru" })
    );
    // Интерфейс воқеан русӣ шуд ва анбори маҳаллӣ низ навишта шуд.
    expect(screen.getByText(translate("ru", "common.save"))).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("ru");
  });

  it("хатои навиштро НИШОН медиҳад ва забони интихобшударо нигоҳ медорад", async () => {
    setup({ fails: true });
    const user = userEvent.setup();
    renderWithLocale(
      <>
        <LocaleProfileSync />
        <LanguageSwitcher />
      </>,
      { locale: "tg" }
    );

    await user.click(screen.getByRole("button", { name: translate("tg", "locale.en") }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(translate("en", "locale.saveFailed"));
    // Бозгашти худсарона интихоби корбарро мекушт — забон ҳамон нав мемонад.
    expect(screen.getByText(translate("en", "common.save"))).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("en");
  });

  it("пас аз вуруд забонро аз ПРОФИЛ мегирад, на аз анбори корбари пешин", async () => {
    const { updateMyPreferences } = setup({ me: makeMe("ru", "user-2") });
    // Дар ҳамин браузер корбари ПЕШИН англисиро интихоб карда буд.
    renderWithLocale(
      <>
        <LocaleProfileSync />
        <LanguageSwitcher />
      </>,
      { locale: "en" }
    );

    await waitFor(() => expect(screen.getByText(translate("ru", "common.save"))).toBeTruthy());
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("ru");
    // Барқарорсозӣ навишти БОЗГАШТ намекунад — вагарна ҳар боркунии саҳифа як
    // `PATCH`-и бемаъно мефиристод.
    expect(updateMyPreferences).not.toHaveBeenCalled();
  });

  it("бе сессия (саҳифаи вуруд) кор мекунад ва ҳеҷ дархост намефиристад", async () => {
    const { updateMyPreferences } = setup();
    const user = userEvent.setup();
    // `LocaleProfileSync` mount НАШУДААСТ — ҳамон ҳолати `/login`.
    renderWithLocale(<LanguageSwitcher />, { locale: "tg" });

    await user.click(screen.getByRole("button", { name: translate("tg", "locale.ru") }));

    expect(screen.getByText(translate("ru", "common.save"))).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("ru");
    expect(updateMyPreferences).not.toHaveBeenCalled();
  });
});

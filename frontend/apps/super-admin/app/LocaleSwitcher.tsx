"use client";

// Интихобкунандаи забони консоли платформа.
//
// *** ЧАРО ИН ҶУЗЪ ПАЙДО ШУД ***
// Интихобкунанда ТАНҲО дар `(platform)/layout.tsx` буд — паси вуруд. Саҳифаи
// `/platform/login` ҳеҷ роҳи иваз кардани забон надошт, ҳол он ки маҳз он ҷо
// матни «рамзи TOTP», «шумо ҳақ надоред» ва хатоҳои вуруд хонда мешаванд.
// Ҳоло ҳамон разметка дар як ҷост ва ҳарду экран онро истифода мебаранд.
//
// Бе сессия `setLocale` танҳо ба `localStorage` менависад (`app/locale.tsx`) —
// ҳеҷ дархости шабака талаб намекунад.

import React from "react";
import { LOCALES, type Locale } from "@buildhub/i18n";

import { useLocale } from "./locale";

export interface LocaleSwitcherProps {
  /** `id`-и `<select>` — бо `<label htmlFor>` мувофиқ аст. */
  id?: string;
  testId?: string;
}

export function LocaleSwitcher({
  id = "platform-locale",
  testId = "platform-locale-switcher",
}: LocaleSwitcherProps) {
  const { locale, setLocale, t } = useLocale();

  return (
    <>
      <label htmlFor={id}>{t("platform.common.language.label")}</label>
      <select
        id={id}
        data-testid={testId}
        value={locale}
        onChange={(event) => setLocale(event.target.value as Locale)}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {t(`platform.common.language.${code}`)}
          </option>
        ))}
      </select>
    </>
  );
}

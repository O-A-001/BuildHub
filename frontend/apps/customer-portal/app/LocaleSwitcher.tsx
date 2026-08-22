"use client";

// Интихобкунандаи забони портали муштарӣ.
//
// *** ЧАРО ИН ҶУЗЪ ПАЙДО ШУД ***
// То ин ҷо интихобкунанда ТАНҲО дар `(portal)/layout.tsx` буд — яъне ПАСИ
// вуруд. Харидори русзабон, ки истиноди даъватро мекушояд, аввал саҳифаи
// `/login`-ро мебинад ва он ҷо ҳеҷ роҳи иваз кардани забон надошт: барои
// расидан ба интихобкунанда ӯ бояд аввал ҳамон саҳифаи нофаҳморо мехонд ва
// ворид мешуд. Ин ҳалқаи баста буд ва маҳз дар экрани МУШТАРӢ — ҷое, ки
// корбар аз ҳама камтар омодагӣ дорад.
//
// *** ЧАРО ИН БЕ СЕССИЯ КОР МЕКУНАД ***
// `LocaleProvider` аз реша печонида шудааст (`app/providers.tsx`) ва
// `setLocale`-и он танҳо ба `localStorage` менависад (`app/locale.tsx`) —
// ҳеҷ дархости шабака талаб намекунад. Навиштан ба ПРОФИЛ кори қабати боло
// аст ва танҳо дар `(portal)/layout.tsx` рух медиҳад, ки сессия дорад: он
// ҳамин ҷузъро бо `onChange`-и худ истифода мебарад.

import React from "react";
import { LOCALES, type Locale } from "@buildhub/i18n";

import { useLocale } from "./locale";

export interface LocaleSwitcherProps {
  /** `id`-и `<select>` — бо `<label htmlFor>` мувофиқ аст. */
  id?: string;
  /**
   * Иваз кардани забон. Пешфарз — танҳо `setLocale` (экрани ТО-ВУРУД: ҷое
   * нест, ки навишт). Қабати бо сессия ин ҷо ҳифзи профилро мегузорад.
   */
  onChange?: (next: Locale) => void;
  /** Ҳангоми навишт баста мешавад — ду дархости паиҳам тартибро мешикананд. */
  disabled?: boolean;
  /** `aria-describedby` барои ҷумлаи хатои ҳифз. */
  describedBy?: string;
  testId?: string;
}

export function LocaleSwitcher({
  id = "portal-locale",
  onChange,
  disabled = false,
  describedBy,
  testId = "portal-locale-switcher",
}: LocaleSwitcherProps) {
  const { locale, setLocale, t } = useLocale();
  const apply = onChange ?? setLocale;

  return (
    <>
      <label htmlFor={id} className="muted">
        {t("customerPortal.common.language.label")}
      </label>
      <select
        id={id}
        data-testid={testId}
        value={locale}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => apply(event.target.value as Locale)}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {t(`customerPortal.common.language.${code}`)}
          </option>
        ))}
      </select>
    </>
  );
}

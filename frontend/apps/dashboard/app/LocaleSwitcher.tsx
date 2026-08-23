"use client";

// Интихобкунандаи забон барои экранҳои ПЕШ АЗ ВУРУД.
//
// *** ЧАРО ҶУЗЪИ ҶУДО, ВА НА НУСХА ДАР ҲАР САҲИФА ***
// То ин ҷо ҳамон панҷ сатр танҳо дар `app/login/page.tsx` ва `app/signup`
// буданд. Ҳамаи экранҳои дигари то-вуруд — вуруди майдонӣ (`/field/login`),
// барқарорсозии парол ва қабули даъват — ҳеҷ роҳи иваз кардани забон
// НАДОШТАНД. Корбари русзабон, ки бори аввал пайвандро мекушояд, саҳифаро бо
// забони пешфарз (тоҷикӣ) мегирифт ва то ворид шудан онро иваз карда
// наметавонист — вале барои ворид шудан ҳамон саҳифаро хондан лозим буд.
//
// Ин ҷо ҳеҷ мантиқи нав нест: ҳамон `useLocale().setLocale`, ҳамон рӯйхати
// ягонаи `LOCALES` ва ҳамон луғати `locale.<code>`. Танҳо ҷои ягонаи он.
//
// *** ЧАРО ИН БЕ СЕССИЯ КОР МЕКУНАД ***
// `LocaleProvider` аз реша печонида шудааст (`app/providers.tsx`), ва
// `setLocale` вақте ки сессия нест, PATCH-и профилро БЕСАДО мепартояд
// (`app/locale.tsx` — `if (persist === null) return`). Яъне интихоб фавран ба
// `localStorage` меафтад ва интерфейс дарҳол иваз мешавад.

import { LOCALES } from "@buildhub/i18n";

import { useLocale } from "./locale";

export interface LocaleSwitcherProps {
  /**
   * Синфи тугмаҳо. Пешфарз `muted` (тугмаҳои ҷудо). Экранҳои то-вуруди
   * dashboard (`components/AuthFrame`) `className="bh-locale"` +
   * `buttonClassName=""` мегузоранд — ҳамон назорати сегментии `globals.css`,
   * ки топбари `(protected)/layout` дорад. Барномаи майдонӣ ин ҷо `bhfl-touch`
   * мегузорад: ҳадафи ламс дар он ҷо ҳатман ≥48px аст (WCAG 2.2 §2.5.8,
   * `features/field/shared/constants.ts`).
   */
  buttonClassName?: string;
  /** Синфи худи гурӯҳ. Пешфарз `row`; `bh-locale` — намуди сегментӣ. */
  className?: string;
  style?: React.CSSProperties;
  /** `data-testid` барои гурӯҳ — тестҳо ҳамин ҷоро мегиранд. */
  testId?: string;
}

export function LocaleSwitcher({
  buttonClassName = "muted",
  className = "row",
  style,
  testId = "locale-switcher",
}: LocaleSwitcherProps) {
  const { t, locale, setLocale } = useLocale();

  return (
    <div
      className={className}
      role="group"
      aria-label={t("nav.language")}
      data-testid={testId}
      style={style}
    >
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          className={buttonClassName}
          // `aria-pressed`, на `aria-current`: ин гурӯҳи тугмаҳои
          // «фишурдашаванда» аст, на навигатсия.
          aria-pressed={code === locale}
          onClick={() => setLocale(code)}
        >
          {t(`locale.${code}`)}
        </button>
      ))}
    </div>
  );
}

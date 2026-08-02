"use client";

// Истинод ба саҳифаи ОММАВИИ тафсилоти квартира (Phase 4.6).
//
// ЧАРО ҶУЗЪИ АЛОҲИДА: то Phase 4.6 route-и `/{locale}/apartments/{slug}`
// вуҷуд надошт ва муҳаррир танҳо пешнамоиш дошт. Акнун таҳриргар бояд
// натиҷаи ВОҚЕИРО дида тавонад — вале ТАНҲО вақте, ки квартира воқеан
// нашр шудааст: истинод ба саҳифаи нанашршуда 404 медод ва таҳриргар
// онро ҳамчун камбудии сайт мефаҳмид.
//
// Роҳ дар ҳамин ҷо сохта мешавад, зеро он қоидаи СОХТИ frontend аст
// (`app/[locale]/apartments/[slug]`), на маълумоти домен: backend
// `detail_path`-ро танҳо дар сарҳади ОММАВӢ бармегардонад ва payload-и
// manage онро надорад.

export interface UnitPublicDetailLinkProps {
  /** Slug-и оммавии профил. */
  slug: string;
  /** Оё квартира воқеан нашр шудааст? */
  published: boolean;
  /** Базаи сайти оммавӣ (`https://demo.example`), бе слэши охир. */
  publicSiteBase: string;
  /** Локали ҷории dashboard — ҳамон забони саҳифаи оммавӣ кушода мешавад. */
  locale: string;
  t: (key: string) => string;
}

/** Роҳи каноникии саҳифаи оммавии квартира. */
export function apartmentPublicPath(locale: string, slug: string): string {
  return `/${locale}/apartments/${encodeURIComponent(slug)}`;
}

export function UnitPublicDetailLink({
  slug,
  published,
  publicSiteBase,
  locale,
  t,
}: UnitPublicDetailLinkProps) {
  // Бе база истинод сохта намешавад: роҳи нисбӣ дар домени dashboard мемонд
  // ва ба 404-и панел мебурд — истиноди шикаста аз набудани он бадтар аст.
  if (!published || slug === "" || publicSiteBase === "") {
    return (
      <p className="muted" data-testid="unit-public-page-hint">
        {t("unitPublic.publicPage")}: {t("unitPublic.publicPageHint")}
      </p>
    );
  }
  const href = `${publicSiteBase.replace(/\/+$/, "")}${apartmentPublicPath(locale, slug)}`;
  return (
    <p className="muted">
      {t("unitPublic.publicPage")}:{" "}
      <a href={href} target="_blank" rel="noopener noreferrer">
        {href}
        <span className="sr-only"> — {t("unitPublic.publicPageOpen")}</span>
      </a>
    </p>
  );
}

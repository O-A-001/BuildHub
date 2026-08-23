"use client";

// Роҳи ноншикастаи (breadcrumbs) саҳифаҳои CRM.
//
// Сохтори дуруст: `<nav aria-label>` -> `<ol>` -> `<li>`. Унсури ОХИРИН
// истинод намешавад ва `aria-current="page"` мегирад — вагарна корбар ба
// саҳифаи ҷории худ «мегузашт» ва screen reader ҷои ҷориро эълон намекард.
//
// Ҷудокунанда `aria-hidden` аст: «/» дар ҳар сатр хонда мешуд ва лентаро
// шинохтан душвор мекард.
//
// Намуд: 12px, хира; истинодҳо ҳамранги матни хира (на кабуд) — лента
// навигатсияи дуюмдараҷа аст ва набояд бо истиноди матнӣ рақобат кунад.

import Link from "next/link";
import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import { crmColors } from "./styles";

export interface CrmBreadcrumbItem {
  /** Калиди устувори React; агар набошад, `href` ё худи матн истифода мешавад. */
  key?: string;
  label: string;
  /** `null`/набудан = унсури ғайриистинодӣ. */
  href?: string | null;
}

export interface CrmBreadcrumbsProps {
  items: readonly CrmBreadcrumbItem[];
  /** Матни `aria-label`-и `<nav>`; пешфарз — `crm.navigation.breadcrumbs`. */
  ariaLabel?: string;
  style?: CSSProperties;
}

export function CrmBreadcrumbs({ items, ariaLabel, style }: CrmBreadcrumbsProps) {
  const { t } = useLocale();
  if (items.length === 0) return null;

  const lastIndex = items.length - 1;

  return (
    // Ном МАҲЗ «роҳи ноншикаста» аст, на «Бахшҳои CRM».
    //
    // ЧАРО ИН ИСЛОҲИ ДАСТРАСӢ АСТ. Дар ҳар саҳифаи CRM ду landmark-и
    // `navigation` ҳаст: менюи бахшҳо (`layout.tsx`) ва ҳамин лента. Пештар
    // ҳарду ЯК ном доштанд, ва рӯйхати landmark-ҳои screen reader ду сатри
    // «Бахшҳои CRM» нишон медод — корбар намедонист, ки кадомаш меню аст.
    // Ҳамин номи такрорӣ ҳар локатори «навигатсия бо номи X»-ро низ дуҷониба
    // мекард.
    <nav aria-label={ariaLabel ?? t("crm.navigation.breadcrumbs")} style={style}>
      <ol
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 6,
          listStyle: "none",
          margin: 0,
          padding: 0,
          fontSize: 12,
          color: crmColors.textMuted,
        }}
      >
        {items.map((item, index) => {
          const isLast = index === lastIndex;
          return (
            <li
              key={item.key ?? item.href ?? `${index}-${item.label}`}
              style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}
            >
              {item.href && !isLast ? (
                <Link href={item.href} className="crm-focusable" style={{ color: crmColors.textMuted }}>
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  style={isLast ? { color: crmColors.textStrong, fontWeight: 500 } : undefined}
                >
                  {item.label}
                </span>
              )}
              {isLast ? null : (
                <span aria-hidden="true" style={{ color: crmColors.borderStrong }}>
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default CrmBreadcrumbs;

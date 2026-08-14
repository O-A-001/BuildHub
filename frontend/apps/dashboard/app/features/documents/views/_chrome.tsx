"use client";

// Ду ёвари МУШТАРАКи чор саҳифаи бахш: банди зерсаҳифаҳо ва роҳи ноншикаста.
//
// *** ЧАРО ФАЙЛИ ҶУДО, НА `shared/chrome.tsx` ***
// Ҳарду ба РЕЕСТРи навигатсия (`../navigation`) такя мекунанд ва ба
// `useAuth`/`usePathname` вобастаанд. Гузоштани онҳо ба `shared/` маънои онро
// дошт, ки қабати муштарак — ки қасдан бе иҷозат ва бе router аст — ба ҳарду
// баста мешавад ва ҳар тести компоненти хурд маҷбур мешуд router-и қалбакӣ
// созад.
//
// Ном бо зерхат оғоз мешавад, то он ҳамчун «саҳифа»-и домен хонда нашавад:
// дар ин папка танҳо view-ҳои воқеӣ мемонанд.

import { usePathname } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import {
  documentNavTrail,
  visibleDocumentNavItems,
  type DocumentNavTrailItem,
} from "../navigation";
import { DocumentTabs, type DocumentBreadcrumbItem } from "../shared";

/**
 * Роҳи ноншикастаи саҳифаи ҶОРӢ бо матни маҳаллисозишуда.
 *
 * Функсияи реестр ҳамчун аргумент дода мешавад (на ҳамеша `documentNavTrail`),
 * то тест битавонад роҳро БЕ router-и Next санҷад — ҳамон намунаи Phase 12.
 */
export function useDocumentTrail(
  trail: (pathname: string) => readonly DocumentNavTrailItem[] = documentNavTrail
): DocumentBreadcrumbItem[] {
  const pathname = usePathname();
  const { t } = useLocale();
  return trail(pathname ?? "").map((item) => ({
    label: t(item.labelKey),
    href: item.href ?? undefined,
  }));
}

/**
 * Банди зерсаҳифаҳои бахш — танҳо он саҳифаҳо, ки корбар ҲАҚ дорад.
 *
 * Банди пинҳоншуда роҳи ЯГОНАи вуруд нест (суроғаро дастӣ низ нависанд
 * мешавад) ва ҳар саҳифа гейти ХУДРО дорад — ин ҷо мо танҳо корбарро аз клики
 * ба 403 нигоҳ медорем.
 */
export function DocumentSectionTabs() {
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const pathname = usePathname() ?? "";

  const items = visibleDocumentNavItems(hasPermission).map((item) => ({
    href: item.href,
    label: t(item.labelKey),
    current: pathname === item.href,
  }));

  return <DocumentTabs items={items} />;
}

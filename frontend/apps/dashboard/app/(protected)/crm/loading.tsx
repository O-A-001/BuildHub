"use client";

// Ҳолати боркунии сегменти CRM (App Router).
//
// Next.js ин файлро ҳамчун `fallback`-и сарҳади Suspense-и худи сегмент
// истифода мебарад — он ДАРУНИ `layout.tsx` render мешавад, бинобар ин меню ва
// роҳи ноншикаста дар ҷои худ мемонанд ва танҳо минтақаи мазмун иваз мешавад.
//
// `"use client"` барои i18n лозим аст: забон дар `LocaleProvider`-и клиентӣ
// нигоҳ дошта мешавад ва танҳо аз он ҷо дастрас аст. Матни сахткодшуда ин ҷо
// мумкин нест.

import { useLocale } from "../../locale";
import { CrmLoadingState } from "../../features/crm/shared/components";

export default function CrmLoading() {
  const { t } = useLocale();
  return <CrmLoadingState variant="panel" rows={4} label={t("crm.common.loading")} />;
}

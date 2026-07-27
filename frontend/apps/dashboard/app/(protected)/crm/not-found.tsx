"use client";

// Ҳолати «саҳифа ёфт нашуд» дар дохили CRM.
//
// Next.js ин файлро ҳам барои роҳи номавҷуди сегмент ва ҳам ҳангоми даъвати
// `notFound()`-и худи саҳифа истифода мебарад. Маҳз барои ҳолати дуюм он
// муҳим аст: саҳифаи тафсилот, ки сатри ҳазфшуда ё бегонаро мепурсад, бояд
// корбарро ба ҷои кордор баргардонад, на ба саҳифаи 404-и умумии барнома —
// он ҷо меню ва контексти CRM нест.
//
// `"use client"` барои i18n лозим аст (забон дар `LocaleProvider` аст).

import Link from "next/link";
import { useLocale } from "../../locale";
import { CRM_HOME_HREF } from "../../features/crm/navigation";
import { CrmErrorState } from "../../features/crm/shared/components";

export default function CrmNotFound() {
  const { t } = useLocale();

  return (
    <CrmErrorState
      variant="notFound"
      action={
        <Link href={CRM_HOME_HREF} className="crm-focusable">
          {t("crm.navigation.backToCrm")}
        </Link>
      }
    />
  );
}

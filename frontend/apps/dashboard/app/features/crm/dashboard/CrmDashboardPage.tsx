"use client";

// Саҳифаи асосии CRM — «Мизи корӣ».
//
// *** ДУ ГЕЙТИ ҶУДОГОНА, НА ЯК ***
// Дар реестри навигатсия `/crm/dashboard` иҷозати худро надорад
// (`permission: null`) — ба он ҳар касе, ки умуман ба CRM дастрасӣ дорад,
// медарояд. Вале мазмуни он аз ДУ манбаи гуногун меояд:
//   * рақамҳо -> `crm_analytics.*` (`analytics_crm.SCOPE_PERMISSIONS`);
//   * лентаи рӯйдодҳо -> `crm_contact.view` Ё `crm_lead.view`
//     (`timeline.VIEW_PERMISSIONS`).
// Агар як гейти умумӣ мегузоштем, агенти фурӯши бе таҳлил саҳифаи комилан
// пӯшидаро медид, ҳарчанд лентаи худро дидан ҳақ дорад. Барои ҳамин ҳар блок
// гейти худро дорад ва ҳолати рад ФИШУРДА аст — саҳифа кор мекунад.
//
// Филтрҳо БЕРУН аз гейтҳо мемонанд: онҳо ба ҳарду блок тааллуқ доранд (лента
// маҳз санаро мегирад) ва ҳолати онҳо дар URL аст, яъне ҳатто корбари бе
// иҷозати таҳлил пайванди филтршударо гум намекунад.

import Link from "next/link";
import { useLocale } from "../../../locale";
import { CrmPageHeader, CrmPermissionGuard } from "../shared";
import { AnalyticsFilterPanel } from "../analytics/AnalyticsFilterPanel";
import { useAnalyticsStyles } from "../analytics/styles";
import { useAnalyticsFilters } from "../analytics/useAnalyticsFilters";
import {
  CRM_ANALYTICS_PERMISSIONS,
  CRM_TIMELINE_PERMISSIONS,
  useAnalyticsOptions,
} from "../analytics/useAnalyticsOptions";
import { DashboardEvents } from "./DashboardEvents";
import { DashboardMetrics } from "./DashboardMetrics";

/** Маршрути таҳлил — ҳамон роҳе, ки дар реестри навигатсия сабт аст. */
const ANALYTICS_HREF = "/crm/analytics";

export function CrmDashboardPage() {
  const { t } = useLocale();
  useAnalyticsStyles();

  const filters = useAnalyticsFilters();
  const options = useAnalyticsOptions(filters.filters.project);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.dashboard.title")}
        subtitle={t("crm.dashboard.subtitle")}
        actions={
          <Link href={ANALYTICS_HREF} className="crm-focusable">
            {t("crm.dashboard.openAnalytics")}
          </Link>
        }
      />

      <AnalyticsFilterPanel state={filters} options={options} />

      <CrmPermissionGuard
        anyOf={CRM_ANALYTICS_PERMISSIONS}
        compact
        message={t("crm.dashboard.metricsForbidden")}
      >
        <DashboardMetrics filters={filters} />
      </CrmPermissionGuard>

      <CrmPermissionGuard
        anyOf={CRM_TIMELINE_PERMISSIONS}
        compact
        message={t("crm.dashboard.events.forbidden")}
      >
        <DashboardEvents filters={filters} />
      </CrmPermissionGuard>
    </div>
  );
}

export default CrmDashboardPage;

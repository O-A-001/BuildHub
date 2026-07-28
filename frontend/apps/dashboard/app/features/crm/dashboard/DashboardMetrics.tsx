"use client";

// Рақамҳои саҳифаи асосӣ — ҳамон `GET /crm/analytics/summary/`.
//
// *** ЧАРО ҲАМОН ENDPOINT, ВАЛЕ НЕ ҲАМОН КОМПОНЕНТ ***
// `SummaryPanel`-и саҳифаи таҳлил дувоздаҳ кортро дар ЯК тӯр мегузорад — он ҷо
// вазифа МУҚОИСА аст. Дар мизи корӣ вазифа дигар аст: «имрӯз чӣ кор кунам?».
// Барои ҳамин ҳамон дувоздаҳ рақам ба СЕ гурӯҳи маъноӣ тақсим мешаванд (кори
// имрӯза -> қубур -> бандҳо) ва матни кӯтоҳтари `crm.dashboard.*`-ро мегиранд.
// Ду компонент ҳамон маълумотро ду хел ҷавоб медиҳанд — ин такрор нест.
//
// Дархост ЯК бор меравад ва ҳамон `usePanelData`-ро истифода мебарад, яъне
// ҳимояи ҷавоби кӯҳна ва бекоркунии дархост ройгон меоянд.
//
// *** ҲАР РАҚАМ ИСТИНОДИ ХУДРО ДОРАД ***
// Рақам бе роҳи давомдиҳӣ нимкора аст: агент «7 lead-и бе масъул»-ро мебинад ва
// бояд онҳоро КУШОДА тавонад, на аз меню аз нав ҷустуҷӯ кунад. Роҳ ва матни
// истинод аз РЕЕСТРи навигатсия гирифта мешаванд, бинобар ин ин ҷо на роҳи хом
// ҳаст ва на матни сахткодшуда.
//
// Истинод ҲАМОН гейти менюро мегузарад (`canSeeCrmNavItem`): корбари бе
// `crm_lead.view` рақами ҷамъбастиро дида метавонад (он аз `crm_analytics.*`
// меояд), вале ба рӯйхати lead-ҳо роҳ надорад — ва истиноди ба «дастрасӣ нест»
// баранда аз набудани истинод бадтар аст.

import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { CrmAnalyticsSummary } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { EnvelopeNotice } from "../analytics/EnvelopeNotice";
import { MetricCard, MetricGrid, type MetricKind } from "../analytics/MetricCard";
import { AnalyticsPanel } from "../analytics/PanelState";
import type { AnalyticsFiltersState } from "../analytics/useAnalyticsFilters";
import { usePanelData } from "../analytics/usePanelData";
import { CountValue, MoneyValue, RateValue } from "../analytics/values";
import { canSeeCrmNavItem, findCrmNavItem } from "../navigation";

interface DashboardMetric {
  /** Қисми охири калиди i18n: `crm.dashboard.<key>` ва `.hint`. */
  key: string;
  kind: MetricKind;
  /**
   * Бахше, ки ин рақамро тафсил медиҳад — роҳи РЕЕСТРи навигатсия.
   *
   * Танҳо роҳи БАХШ, бе филтр: филтри тайёр коди ҳолат/ҳарорат мехост, ва
   * enum-и хом дар frontend мамнӯъ аст. Корбар филтрро дар худи саҳифа мегузорад.
   */
  href: string;
  render: (data: CrmAnalyticsSummary) => ReactNode;
}

interface DashboardSection {
  /** Калиди сарлавҳаи гурӯҳ. */
  titleKey: string;
  metrics: readonly DashboardMetric[];
}

/**
 * Се гурӯҳ бо тартиби «чӣ қадар зуд амал талаб мекунад».
 *
 * Аввал он чизе, ки имрӯз кор мехоҳад; баъд пул ва натиҷа; дар охир бандҳо, ки
 * мӯҳлати сахт доранд.
 */
const LEADS_HREF = "/crm/leads";
const ACTIVITIES_HREF = "/crm/activities";
const SHOWINGS_HREF = "/crm/showings";
const PIPELINE_HREF = "/crm/pipeline";
const OPPORTUNITIES_HREF = "/crm/opportunities";
const RESERVATIONS_HREF = "/crm/reservations";

const SECTIONS: readonly DashboardSection[] = [
  {
    titleKey: "crm.dashboard.section.work",
    metrics: [
      {
        key: "newLeads",
        kind: "period",
        href: LEADS_HREF,
        render: (d) => <CountValue value={d.new_leads} />,
      },
      {
        key: "unassignedLeads",
        kind: "snapshot",
        href: LEADS_HREF,
        render: (d) => <CountValue value={d.unassigned_leads} />,
      },
      {
        key: "hotLeads",
        kind: "snapshot",
        href: LEADS_HREF,
        render: (d) => <CountValue value={d.hot_leads} />,
      },
      {
        key: "overdueFollowups",
        kind: "snapshot",
        href: LEADS_HREF,
        render: (d) => <CountValue value={d.overdue_followups} />,
      },
      {
        key: "todayActivities",
        kind: "snapshot",
        href: ACTIVITIES_HREF,
        render: (d) => <CountValue value={d.today_activities} />,
      },
      {
        key: "todayShowings",
        kind: "snapshot",
        href: SHOWINGS_HREF,
        render: (d) => <CountValue value={d.today_showings} />,
      },
    ],
  },
  {
    titleKey: "crm.dashboard.section.pipeline",
    metrics: [
      {
        key: "pipelineValue",
        kind: "snapshot",
        href: PIPELINE_HREF,
        render: (d) => <MoneyValue value={d.pipeline_value} />,
      },
      {
        key: "weightedPipelineValue",
        kind: "snapshot",
        href: PIPELINE_HREF,
        render: (d) => <MoneyValue value={d.weighted_pipeline_value} />,
      },
      {
        key: "wonThisPeriod",
        kind: "period",
        href: OPPORTUNITIES_HREF,
        render: (d) => <CountValue value={d.won_this_period} />,
      },
      {
        key: "conversionRate",
        kind: "period",
        href: OPPORTUNITIES_HREF,
        render: (d) => <RateValue value={d.conversion_rate} />,
      },
    ],
  },
  {
    titleKey: "crm.dashboard.section.reservations",
    metrics: [
      {
        key: "activeHolds",
        kind: "snapshot",
        href: RESERVATIONS_HREF,
        render: (d) => <CountValue value={d.active_holds} />,
      },
      {
        key: "expiringHolds",
        kind: "snapshot",
        href: RESERVATIONS_HREF,
        render: (d) => <CountValue value={d.expiring_holds} />,
      },
    ],
  },
];

export function DashboardMetrics({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const query = usePanelData<CrmAnalyticsSummary>(filters, (api, params) => api.summary(params));
  const data = query.data;

  /** Истиноди «ба ин бахш» ё `null`, агар корбар бахшро надида бошад. */
  const sectionLink = (href: string): ReactNode => {
    const item = findCrmNavItem(href);
    if (item === null || !canSeeCrmNavItem(item, hasPermission)) return null;
    return (
      <Link href={href} className="crm-focusable" style={{ fontSize: 12 }}>
        {t(item.labelKey)}
      </Link>
    );
  };

  return (
    <AnalyticsPanel
      title={t("crm.dashboard.title")}
      description={t("crm.dashboard.subtitle")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      emptyTitle={t("crm.dashboard.emptyTitle")}
      emptyHint={t("crm.dashboard.emptyHint")}
      meta={<EnvelopeNotice envelope={data} />}
    >
      {data === null ? null : (
        <div className="stack" style={{ gap: 18 }}>
          {SECTIONS.map((section) => (
            <div key={section.titleKey} className="stack" style={{ gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>{t(section.titleKey)}</h3>
              <MetricGrid>
                {section.metrics.map((metric) => (
                  <MetricCard
                    key={metric.key}
                    label={t(`crm.dashboard.${metric.key}`)}
                    hint={t(`crm.dashboard.${metric.key}.hint`)}
                    kind={metric.kind}
                    value={metric.render(data)}
                    action={sectionLink(metric.href)}
                  />
                ))}
              </MetricGrid>
            </div>
          ))}
        </div>
      )}
    </AnalyticsPanel>
  );
}

export default DashboardMetrics;

"use client";

// Саҳифаи «Таҳлили фурӯш» — ҳашт бахш дар як маршрут.
//
// *** ЧАРО TAB, НА ҲАШТ МАРШРУТ ***
// Ҳашт ҳисобот АЙНАН ҳамон ҳашт филтрро мегиранд. Бо ҳашт маршрут корбар
// ҳангоми гузариш филтрҳои худро гум мекард (ё мо маҷбур мешудем онҳоро дар ҳар
// истинод дастӣ кӯчонем). Дар як маршрут филтрҳо дар query string мемонанд ва
// гузариши байни бахшҳо онҳоро нигоҳ медорад.
//
// *** ФАҚАТ БАХШИ ФАЪОЛ ДАРХОСТ МЕФИРИСТАД ***
// Ҳар панел `useCrmQuery`-и худро дорад ва танҳо ҳангоми render мешавад.
// Кушодани саҳифа ЯК дархост медиҳад, на ҳашт. Гузариш ба бахши дигар дархости
// ҳамон бахшро оғоз мекунад; бозгашт ба бахши пешина дархостро такрор мекунад —
// ин қасдан аст, зеро ҳисобот бо вақт кӯҳна мешавад.
//
// *** БАХШИ ФАЪОЛ ДАР URL АСТ ***
// `?tab=funnel` — пайванди «ба воронкаи ман нигоҳ кун» кор мекунад ва тугмаи
// «бозгашт»-и браузер байни бахшҳо мегардад.
//
// Иҷозат: гейт бо СЕ коди `analytics_crm.SCOPE_PERMISSIONS` (ҳар яке кифоя аст).
// Ин такрори санҷиши сервер нест — сервер ба ҳар ҳол мебандад; ин танҳо ба
// корбар мегӯяд, ки чиро пурсидан лозим аст.

import { useCallback, useId, useMemo, useRef } from "react";
import type { KeyboardEvent } from "react";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import { CrmPageHeader, CrmPermissionGuard } from "../shared";
import { AnalyticsFilterPanel } from "./AnalyticsFilterPanel";
import { useAnalyticsStyles } from "./styles";
import { useAnalyticsFilters } from "./useAnalyticsFilters";
import { CRM_ANALYTICS_PERMISSIONS, useAnalyticsOptions } from "./useAnalyticsOptions";
import { ActivitiesPanel } from "./panels/ActivitiesPanel";
import { AgentsPanel } from "./panels/AgentsPanel";
import { FunnelPanel } from "./panels/FunnelPanel";
import { PipelinePanel } from "./panels/PipelinePanel";
import { ReservationsPanel } from "./panels/ReservationsPanel";
import { ShowingsPanel } from "./panels/ShowingsPanel";
import { SourcesPanel } from "./panels/SourcesPanel";
import { SummaryPanel } from "./panels/SummaryPanel";
import type { AnalyticsFiltersState } from "./useAnalyticsFilters";

/** Як бахши таҳлил. */
interface AnalyticsTab {
  id: string;
  labelKey: string;
  Panel: (props: { filters: AnalyticsFiltersState }) => JSX.Element;
}

/** Тартиб маънои корӣ дорад: аз ҷамъбаст ба тафсилот. */
const TABS: readonly AnalyticsTab[] = [
  { id: "summary", labelKey: "crm.analytics.tab.summary", Panel: SummaryPanel },
  { id: "funnel", labelKey: "crm.analytics.tab.funnel", Panel: FunnelPanel },
  { id: "pipeline", labelKey: "crm.analytics.tab.pipeline", Panel: PipelinePanel },
  { id: "sources", labelKey: "crm.analytics.tab.sources", Panel: SourcesPanel },
  { id: "agents", labelKey: "crm.analytics.tab.agents", Panel: AgentsPanel },
  { id: "activities", labelKey: "crm.analytics.tab.activities", Panel: ActivitiesPanel },
  { id: "showings", labelKey: "crm.analytics.tab.showings", Panel: ShowingsPanel },
  { id: "reservations", labelKey: "crm.analytics.tab.reservations", Panel: ReservationsPanel },
];

const TAB_DEFAULTS = { tab: TABS[0]?.id ?? "summary" };

export function CrmAnalyticsPage() {
  const { t } = useLocale();
  useAnalyticsStyles();

  const filters = useAnalyticsFilters();
  const options = useAnalyticsOptions(filters.filters.project);
  const [tabState, setTabState] = useQueryState(TAB_DEFAULTS);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const baseId = useId();

  // `?tab=` -и нодуруст (пайванди кӯҳна, хатои чоп) набояд саҳифаи холӣ диҳад.
  const activeIndex = useMemo(() => {
    const index = TABS.findIndex((tab) => tab.id === tabState.tab);
    return index === -1 ? 0 : index;
  }, [tabState.tab]);
  const active = TABS[activeIndex] ?? TABS[0];

  const selectTab = useCallback(
    (index: number) => {
      const tab = TABS[index];
      if (tab === undefined) return;
      setTabState({ tab: tab.id });
      // Фокус ҳамроҳи интихоб ҳаракат мекунад — талаботи қолаби «tabs» -и WAI-ARIA
      // барои идораи бо клавиатура.
      tabRefs.current[tab.id]?.focus();
    },
    [setTabState]
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const last = TABS.length - 1;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        selectTab(activeIndex === last ? 0 : activeIndex + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        selectTab(activeIndex === 0 ? last : activeIndex - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        selectTab(0);
      } else if (event.key === "End") {
        event.preventDefault();
        selectTab(last);
      }
    },
    [activeIndex, selectTab]
  );

  if (active === undefined) return null;
  const ActivePanel = active.Panel;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader title={t("crm.analytics.title")} subtitle={t("crm.analytics.subtitle")} />

      <CrmPermissionGuard anyOf={CRM_ANALYTICS_PERMISSIONS}>
        <div className="stack" style={{ gap: 16 }}>
          <AnalyticsFilterPanel state={filters} options={options} />

          <div
            className="crm-analytics-tabs"
            role="tablist"
            aria-label={t("crm.analytics.tabsLabel")}
            onKeyDown={onKeyDown}
          >
            {TABS.map((tab, index) => {
              const selected = index === activeIndex;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[tab.id] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${tab.id}`}
                  className="crm-analytics-tab"
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel-${tab.id}`}
                  // Roving tabindex: танҳо tab-и фаъол ба тартиби Tab дохил
                  // мешавад, боқӣ бо тирчаҳо дастрасанд.
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(index)}
                >
                  {t(tab.labelKey)}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${baseId}-panel-${active.id}`}
            aria-labelledby={`${baseId}-tab-${active.id}`}
            tabIndex={0}
          >
            <ActivePanel filters={filters} />
          </div>
        </div>
      </CrmPermissionGuard>
    </div>
  );
}

export default CrmAnalyticsPage;

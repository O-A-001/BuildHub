"use client";

// Ҷадвали deal-ҳо — рӯйхати асосӣ ва намуди алтернативии тахтаи Kanban.
//
// ЯК ҶАДВАЛ БАРОИ ДУ САҲИФА қасдан аст: намуди ҷадвалии қубур бояд АЙНАН ҳамон
// маълумотро нишон диҳад, ки тахта нишон медиҳад — вагарна «намуди дастрас»
// нусхаи камбизоат мешуд ва корбари клавиатурӣ маълумоти камтар медид.
//
// СОРТИРОВКА танҳо аз рӯи майдонҳое, ки backend воқеан қабул мекунад
// (`OPPORTUNITY_ORDERING_FIELDS`). Сутуни бе чунин майдон `sortable` намешавад
// — тугмае, ки ҳеҷ коре намекунад, аз набудани тугма бадтар аст.
//
// ҲЕҶ ENUM-и ХОМ: ҳолат ва афзалият тавассути `useCrmDictionaries().label(...)`
// мегузаранд; номи марҳила матни ШИРКАТ аст ва аз худи сатр гирифта мешавад.

import { useMemo } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import type { OpportunityListItem } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmCurrency,
  CrmDataTable,
  CrmDateTime,
  CrmPriorityBadge,
  CrmStatusBadge,
  crmColors,
  formatPercent,
  useCrmDictionaries,
  type CrmColumn,
} from "../shared";
import { OPPORTUNITY_ENUMS, opportunityHref } from "./constants";
import { isStaleRow, stageAgeDays } from "./stageAge";

export interface OpportunityTableProps {
  rows: readonly OpportunityListItem[];
  loading: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  onRetry?: () => void;
  ordering?: string | null;
  onOrderingChange?: (ordering: string) => void;
  /** `true` = рӯйхат филтр шудааст (матни ҳолати холӣ фарқ мекунад). */
  filtered?: boolean;
  /** Сутуни амалҳо; агар набошад, сутун умуман render намешавад. */
  renderActions?: (row: OpportunityListItem) => ReactNode;
  /** Сутуни марҳиларо нишон медиҳад (барои намуди ҷадвалии қубур). */
  showStage?: boolean;
  /** Филтри `stale` фаъол аст — ҳамаи сатрҳо кӯҳнашудаанд. */
  staleFilterActive?: boolean;
  /** Остонаи ОШКОРОи корбар; `0` = набуд. */
  staleDays?: number;
  /** Лаҳзаи «ҳозир» — барои тести детерминистӣ. */
  now?: Date | number;
  emptyAction?: ReactNode;
}

export function OpportunityTable({
  rows,
  loading,
  error = null,
  onRetry,
  ordering,
  onOrderingChange,
  filtered = false,
  renderActions,
  showStage = true,
  staleFilterActive = false,
  staleDays = 0,
  now,
  emptyAction,
}: OpportunityTableProps) {
  const { locale, t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const columns = useMemo<Array<CrmColumn<OpportunityListItem>>>(() => {
    const list: Array<CrmColumn<OpportunityListItem>> = [
      {
        key: "title",
        header: t("crm.opportunities.columnTitle"),
        render: (row) => (
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Link href={opportunityHref(row.id)} className="crm-focusable">
              {row.title === "" ? t("crm.opportunities.untitled") : row.title}
            </Link>
            {row.lead_title === "" ? null : (
              <span style={{ fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.opportunities.columnLead")}: {row.lead_title}
              </span>
            )}
          </span>
        ),
      },
      {
        key: "contact",
        header: t("crm.opportunities.columnContact"),
        render: (row) =>
          row.contact_name === "" ? (
            <span style={{ color: crmColors.textMuted }}>{t("crm.common.notSet")}</span>
          ) : (
            <span>{row.contact_name}</span>
          ),
      },
    ];

    if (showStage) {
      list.push({
        key: "stage",
        header: t("crm.opportunities.columnStage"),
        render: (row) => <CrmStatusBadge label={row.stage_name} code={row.stage_code} />,
      });
    }

    list.push(
      {
        key: "status",
        header: t("crm.opportunities.columnStatus"),
        render: (row) => (
          <CrmStatusBadge
            label={dictionaries.label(OPPORTUNITY_ENUMS.status, row.status)}
            code={row.status}
          />
        ),
      },
      {
        key: "priority",
        header: t("crm.opportunities.columnPriority"),
        hideOnMobile: true,
        render: (row) => (
          <CrmPriorityBadge
            label={dictionaries.label(OPPORTUNITY_ENUMS.priority, row.priority)}
            code={row.priority}
          />
        ),
      },
      {
        key: "assigned_to",
        header: t("crm.opportunities.columnAssignee"),
        render: (row) =>
          row.assigned_to_name === "" ? (
            <span style={{ color: crmColors.textMuted }}>{t("crm.common.notSet")}</span>
          ) : (
            <span>{row.assigned_to_name}</span>
          ),
      },
      {
        key: "sales_team",
        header: t("crm.opportunities.columnTeam"),
        hideOnMobile: true,
        render: (row) => <span>{row.sales_team_name || t("crm.common.notSet")}</span>,
      },
      {
        key: "project",
        header: t("crm.opportunities.columnProject"),
        hideOnMobile: true,
        render: (row) => <span>{row.primary_project_name || t("crm.common.notSet")}</span>,
      },
      {
        key: "unit",
        header: t("crm.opportunities.columnUnit"),
        hideOnMobile: true,
        render: (row) => <span>{row.primary_unit_number || t("crm.common.notSet")}</span>,
      },
      {
        key: "estimated_value",
        header: t("crm.opportunities.columnValue"),
        align: "end",
        sortable: true,
        render: (row) => <CrmCurrency value={row.estimated_value} currency={row.currency} />,
      },
      {
        key: "weighted_value",
        header: t("crm.opportunities.columnWeighted"),
        align: "end",
        sortable: true,
        hideOnMobile: true,
        render: (row) => <CrmCurrency value={row.weighted_value} currency={row.currency} />,
      },
      {
        key: "probability",
        header: t("crm.opportunities.columnProbability"),
        align: "end",
        hideOnMobile: true,
        render: (row) => <span>{formatPercent(`${row.probability_percent}`, locale, 0)}</span>,
      },
      {
        key: "expected_close_date",
        header: t("crm.opportunities.columnCloseDate"),
        sortable: true,
        render: (row) => <CrmDateTime value={row.expected_close_date} mode="date" />,
      },
      {
        key: "stage_entered_at",
        header: t("crm.opportunities.columnStageAge"),
        sortable: true,
        render: (row) => {
          const age = stageAgeDays(row.stage_entered_at, now);
          const stale = isStaleRow({
            staleFilterActive,
            staleDays,
            ageDays: age,
          });
          return (
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span>
                {age === null
                  ? t("crm.common.notSet")
                  : `${age} ${t("crm.opportunities.daysInStage")}`}
              </span>
              {stale ? (
                <CrmStatusBadge
                  label={t("crm.opportunities.stale")}
                  tone="warning"
                  title={t("crm.opportunities.staleHint")}
                />
              ) : null}
            </span>
          );
        },
      },
      {
        key: "created_at",
        header: t("crm.opportunities.columnCreated"),
        sortable: true,
        hideOnMobile: true,
        render: (row) => <CrmDateTime value={row.created_at} mode="date" />,
      }
    );

    if (renderActions !== undefined) {
      list.push({
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) => renderActions(row),
      });
    }

    return list;
  }, [dictionaries, locale, now, renderActions, showStage, staleDays, staleFilterActive, t]);

  return (
    <CrmDataTable<OpportunityListItem>
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      caption={t("crm.opportunities.tableCaption")}
      loading={loading}
      error={error}
      onRetry={onRetry}
      ordering={ordering}
      onOrderingChange={onOrderingChange}
      filtered={filtered}
      // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА `filtered` ВОБАСТА АСТ ***
      // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад, пас
      // матни доимии «ҳанӯз ягон deal нест» ҳангоми филтри фаъол дурӯғ мебуд:
      // deal-ҳо ҳастанд, танҳо ин филтр онҳоро намебинад.
      // Ҳамин ифода `emptyAction`-ро низ хомӯш мекунад — тугмаи «Deal-и нав»
      // дар ҳолати филтршуда холӣ будани қубурро тасдиқ мекард.
      emptyTitle={
        filtered ? t("crm.opportunities.emptyFiltered") : t("crm.opportunities.empty")
      }
      emptyHint={
        filtered ? t("crm.opportunities.emptyFilteredHint") : t("crm.opportunities.emptyHint")
      }
      emptyAction={filtered ? null : emptyAction}
    />
  );
}

export default OpportunityTable;

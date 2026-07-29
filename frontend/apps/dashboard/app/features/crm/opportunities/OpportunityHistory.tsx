"use client";

// Таърихи марҳилаҳои deal — ҷадвали append-only.
//
// Ҳамон сатр СЕ навъи рӯйдодро тасвир мекунад ва фарқи онҳо танҳо аз мазмуни
// майдонҳо маълум мешавад:
//   * ҳаракати марҳила — `from_stage !== to_stage`;
//   * тағйири ҳолат (бурд/бохт) — `from_status !== to_status`;
//   * таъинот — марҳила ва ҳолат намеғурранд, вале `metadata` майдонҳои
//     `previous_assigned_to`/`assigned_to` дорад.
// Ҷадвал ҳеҷ кадоми онҳоро «тафсир» намекунад ва ҳама майдонҳоро чунон ки
// ҳастанд нишон медиҳад — ин таърих аст ва бояд шаффоф бошад.
//
// Номи МАРҲИЛА аз луғат гирифта мешавад (сатр танҳо ID дорад); коди МАНБАЪ аз
// `/crm/meta/enums/` (`CRMHistorySource`).

import { useMemo } from "react";
import type { OpportunityStageHistoryItem } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmDateTime,
  CrmStatusBadge,
  crmColors,
  useCrmDictionaries,
  type CrmColumn,
} from "../shared";
import { OPPORTUNITY_ENUMS } from "./constants";

export interface OpportunityHistoryProps {
  rows: readonly OpportunityStageHistoryItem[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function OpportunityHistory({
  rows,
  loading,
  error = null,
  onRetry,
}: OpportunityHistoryProps) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const stageName = useMemo(
    () =>
      (id: string | null): string => {
        if (id === null) return "";
        return dictionaries.data.dealStages.find((stage) => stage.id === id)?.name ?? id;
      },
    [dictionaries.data.dealStages]
  );

  const columns = useMemo<Array<CrmColumn<OpportunityStageHistoryItem>>>(
    () => [
      {
        key: "created_at",
        header: t("crm.opportunities.historyWhen"),
        render: (row) => <CrmDateTime value={row.created_at} mode="datetime" />,
      },
      {
        key: "from",
        header: t("crm.opportunities.historyFrom"),
        render: (row) => (
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span>{stageName(row.from_stage) || t("crm.common.none")}</span>
            {row.from_status === "" ? null : (
              <span style={{ fontSize: 12, color: crmColors.textMuted }}>
                {dictionaries.label(OPPORTUNITY_ENUMS.status, row.from_status)}
              </span>
            )}
          </span>
        ),
      },
      {
        key: "to",
        header: t("crm.opportunities.historyTo"),
        render: (row) => (
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span>{stageName(row.to_stage) || t("crm.common.none")}</span>
            {row.to_status === "" ? null : (
              <CrmStatusBadge
                label={dictionaries.label(OPPORTUNITY_ENUMS.status, row.to_status)}
                code={row.to_status}
              />
            )}
          </span>
        ),
      },
      {
        key: "reason",
        header: t("crm.opportunities.historyReason"),
        render: (row) =>
          row.reason === "" ? (
            <span style={{ color: crmColors.textMuted }}>{t("crm.common.none")}</span>
          ) : (
            <span>{row.reason}</span>
          ),
      },
      {
        key: "source",
        header: t("crm.opportunities.historySource"),
        hideOnMobile: true,
        render: (row) => (
          <span>{dictionaries.label(OPPORTUNITY_ENUMS.historySource, row.source)}</span>
        ),
      },
      {
        key: "actor_role",
        header: t("crm.opportunities.historyActor"),
        hideOnMobile: true,
        render: (row) =>
          row.actor_role === "" ? (
            <span style={{ color: crmColors.textMuted }}>{t("crm.common.unknown")}</span>
          ) : (
            <span>{row.actor_role}</span>
          ),
      },
    ],
    [dictionaries, stageName, t]
  );

  return (
    <CrmDataTable<OpportunityStageHistoryItem>
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      caption={t("crm.opportunities.historyCaption")}
      loading={loading}
      error={error}
      onRetry={onRetry}
      emptyTitle={t("crm.opportunities.historyEmpty")}
      emptyHint={t("crm.opportunities.historyEmptyHint")}
    />
  );
}

export default OpportunityHistory;

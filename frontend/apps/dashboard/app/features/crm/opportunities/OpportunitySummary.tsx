"use client";

// Панели тафсилоти deal — ҳамаи майдонҳои `OpportunitySerializer`.
//
// Компонент ПРЕЗЕНТАТСИОНӢ аст: маълумот аз prop меояд ва ҳеҷ дархост
// намефиристад.
//
// ДУ САРЧАШМАИ НОМ:
//   * `detail` — қиматҳои ҳақиқӣ ва `row_version` (ягона манбаи навтарин);
//   * `row` — ҳамон deal дар шакли РӮЙХАТ, ки танҳо номҳои НАМОИШиро медиҳад
//     (ниг. `useOpportunityRow`). Агар он набошад, ба ҷои ном ID нишон дода
//     мешавад — ҳеҷ ном ихтироъ намешавад.
//
// Номи МАРҲИЛА, ДАСТА ва САБАБИ БОХТ аз луғатҳо гирифта мешаванд: онҳо ҳамеша
// дар кэши `useCrmDictionaries` ҳастанд ва дархости иловагӣ талаб намекунанд.

import type { ReactNode } from "react";
import Link from "next/link";
import type { OpportunityDetail, OpportunityListItem } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmCurrency,
  CrmDateTime,
  CrmDecimal,
  CrmPriorityBadge,
  CrmStatusBadge,
  crmColors,
  formatPercent,
  panelStyle,
  useCrmDictionaries,
} from "../shared";
import { OPPORTUNITY_ENUMS } from "./constants";
import { stageAgeDays } from "./stageAge";

export interface OpportunitySummaryProps {
  detail: OpportunityDetail;
  /** Сатри рӯйхат бо номҳои намоишӣ; `null` = танҳо ID дастрас аст. */
  row: OpportunityListItem | null;
  now?: Date | number;
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <dt style={{ fontSize: 12, color: crmColors.textMuted, fontWeight: 600 }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 14, color: crmColors.text }}>{children}</dd>
    </div>
  );
}

const LIST_STYLE: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: 16,
  margin: 0,
};

export function OpportunitySummary({ detail, row, now }: OpportunitySummaryProps) {
  const { locale, t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const notSet = <span style={{ color: crmColors.textMuted }}>{t("crm.common.notSet")}</span>;

  const stage = dictionaries.data.dealStages.find((item) => item.id === detail.stage);
  const team = dictionaries.data.salesTeams.find((item) => item.id === detail.sales_team);
  const lostReason = dictionaries.data.lostReasons.find((item) => item.id === detail.lost_reason);

  const age = stageAgeDays(detail.stage_entered_at, now);

  /** Ном, агар маълум бошад; вагарна ID-и хом. Ҳеҷ гоҳ сатри холӣ. */
  const nameOrId = (name: string | undefined, id: string | null): ReactNode => {
    if (name !== undefined && name !== "") return name;
    if (id === null || id === "") return notSet;
    return (
      <code style={{ fontSize: 12, wordBreak: "break-all" }}>{id}</code>
    );
  };

  const closed = detail.won_at !== null || detail.lost_at !== null || detail.archived_at !== null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={panelStyle} aria-labelledby="op-section-main">
        <h2 id="op-section-main" style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("crm.opportunities.sectionMain")}
        </h2>
        <dl style={LIST_STYLE}>
          <Item label={t("crm.opportunities.fieldContact")}>
            {row !== null && row.contact_name !== "" ? (
              <Link
                href={`/crm/contacts/${detail.contact}`}
                className="crm-focusable"
                title={t("crm.opportunities.openContact")}
              >
                {row.contact_name}
              </Link>
            ) : (
              nameOrId(undefined, detail.contact)
            )}
          </Item>

          <Item label={t("crm.opportunities.fieldLead")}>
            {detail.lead === null ? (
              notSet
            ) : (
              <Link
                href={`/crm/leads/${detail.lead}`}
                className="crm-focusable"
                title={t("crm.opportunities.openLead")}
              >
                {row !== null && row.lead_title !== "" ? row.lead_title : detail.lead}
              </Link>
            )}
          </Item>

          <Item label={t("crm.opportunities.columnStage")}>
            <CrmStatusBadge
              label={stage?.name ?? row?.stage_name ?? ""}
              labelKey={stage === undefined && row === null ? "crm.common.unknown" : undefined}
              code={stage?.code ?? row?.stage_code ?? null}
            />
          </Item>

          <Item label={t("crm.opportunities.columnStatus")}>
            <CrmStatusBadge
              label={dictionaries.label(OPPORTUNITY_ENUMS.status, detail.status)}
              code={detail.status}
            />
          </Item>

          <Item label={t("crm.opportunities.fieldPriority")}>
            <CrmPriorityBadge
              label={dictionaries.label(OPPORTUNITY_ENUMS.priority, detail.priority)}
              code={detail.priority}
            />
          </Item>

          <Item label={t("crm.opportunities.columnAssignee")}>
            {nameOrId(row?.assigned_to_name, detail.assigned_to)}
          </Item>

          <Item label={t("crm.opportunities.fieldSalesTeam")}>
            {nameOrId(team?.name ?? row?.sales_team_name, detail.sales_team)}
          </Item>
        </dl>
      </section>

      <section style={panelStyle} aria-labelledby="op-section-value">
        <h2 id="op-section-value" style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("crm.opportunities.sectionValue")}
        </h2>
        <dl style={LIST_STYLE}>
          <Item label={t("crm.opportunities.fieldEstimatedValue")}>
            <CrmCurrency value={detail.estimated_value} currency={detail.currency} bold />
          </Item>
          <Item label={t("crm.opportunities.fieldProbability")}>
            {formatPercent(`${detail.probability_percent}`, locale, 0)}
          </Item>
          <Item label={t("crm.opportunities.fieldWeighted")}>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <CrmCurrency value={detail.weighted_value} currency={detail.currency} />
              <span style={{ fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.opportunities.fieldWeightedHelp")}
              </span>
            </span>
          </Item>
          <Item label={t("crm.opportunities.fieldOfferedPrice")}>
            <CrmCurrency value={detail.offered_price} currency={detail.currency} />
          </Item>
          <Item label={t("crm.opportunities.fieldDiscountType")}>
            {dictionaries.label(OPPORTUNITY_ENUMS.discountType, detail.discount_type)}
          </Item>
          <Item label={t("crm.opportunities.fieldDiscountValue")}>
            <CrmDecimal value={detail.discount_value} />
          </Item>
          <Item label={t("crm.opportunities.fieldFinalPrice")}>
            <CrmCurrency value={detail.final_offered_price} currency={detail.currency} />
          </Item>
        </dl>
      </section>

      <section style={panelStyle} aria-labelledby="op-section-planning">
        <h2 id="op-section-planning" style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("crm.opportunities.sectionPlanning")}
        </h2>
        <dl style={LIST_STYLE}>
          <Item label={t("crm.opportunities.fieldExpectedCloseDate")}>
            <CrmDateTime value={detail.expected_close_date} mode="date" />
          </Item>
          <Item label={t("crm.opportunities.fieldNextAction")}>
            {detail.next_action === "" ? notSet : detail.next_action}
          </Item>
          <Item label={t("crm.opportunities.fieldNextActionAt")}>
            <CrmDateTime value={detail.next_action_at} mode="datetime" />
          </Item>
          <Item label={t("crm.opportunities.fieldStageEnteredAt")}>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <CrmDateTime value={detail.stage_entered_at} mode="datetime" />
              {age === null ? null : (
                <span style={{ fontSize: 12, color: crmColors.textMuted }}>
                  {age} {t("crm.opportunities.daysInStage")}
                </span>
              )}
            </span>
          </Item>
        </dl>
      </section>

      <section style={panelStyle} aria-labelledby="op-section-relations">
        <h2 id="op-section-relations" style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("crm.opportunities.sectionRelations")}
        </h2>
        <dl style={LIST_STYLE}>
          <Item label={t("crm.opportunities.fieldProject")}>
            {nameOrId(row?.primary_project_name, detail.primary_project)}
          </Item>
          <Item label={t("crm.opportunities.fieldUnit")}>
            {nameOrId(row?.primary_unit_number, detail.primary_unit)}
          </Item>
        </dl>
      </section>

      {closed ? (
        <section style={panelStyle} aria-labelledby="op-section-outcome">
          <h2 id="op-section-outcome" style={{ margin: "0 0 12px", fontSize: 16 }}>
            {t("crm.opportunities.sectionOutcome")}
          </h2>
          <dl style={LIST_STYLE}>
            <Item label={t("crm.opportunities.fieldWonAt")}>
              <CrmDateTime value={detail.won_at} mode="datetime" />
            </Item>
            <Item label={t("crm.opportunities.fieldExternalReference")}>
              {detail.external_reference === "" ? notSet : detail.external_reference}
            </Item>
            <Item label={t("crm.opportunities.fieldLostAt")}>
              <CrmDateTime value={detail.lost_at} mode="datetime" />
            </Item>
            <Item label={t("crm.opportunities.fieldLostReasonValue")}>
              {nameOrId(lostReason?.name, detail.lost_reason)}
            </Item>
            <Item label={t("crm.opportunities.fieldLostComment")}>
              {detail.lost_comment === "" ? notSet : detail.lost_comment}
            </Item>
            <Item label={t("crm.opportunities.fieldArchivedAt")}>
              <CrmDateTime value={detail.archived_at} mode="datetime" />
            </Item>
          </dl>
        </section>
      ) : null}

      {/*
        КОРИ МАРБУТ. Deal объектҳои марбути худро дорад (фаъолият, намоиш,
        банд), вале ҳар яке домени ҶУДОГОНА бо саҳифаи худ аст. Ба ҷои такрори
        API-и он доменҳо (ду сарчашмаи ҳақиқат) ин ҷо истиноди ФИЛТРШУДА дода
        мешавад: рӯйхати ҳар домен филтри `?opportunity=` дорад ва маҳз ҳамон
        deal-ро нишон медиҳад.
      */}
      <nav style={panelStyle} aria-label={t("crm.opportunities.sectionRelations")}>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <li>
            <Link href={`/crm/activities?opportunity=${detail.id}`} className="crm-focusable">
              {t("crm.opportunities.relatedActivities")}
            </Link>
          </li>
          <li>
            <Link href={`/crm/showings?opportunity=${detail.id}`} className="crm-focusable">
              {t("crm.opportunities.relatedShowings")}
            </Link>
          </li>
          <li>
            <Link href={`/crm/reservations?opportunity=${detail.id}`} className="crm-focusable">
              {t("crm.opportunities.relatedReservations")}
            </Link>
          </li>
        </ul>
      </nav>

      <section style={panelStyle} aria-label={t("crm.common.details")}>
        <dl style={LIST_STYLE}>
          <Item label={t("crm.common.createdAt")}>
            <CrmDateTime value={detail.created_at} mode="datetime" />
          </Item>
          <Item label={t("crm.common.updatedAt")}>
            <CrmDateTime value={detail.updated_at} mode="datetime" />
          </Item>
        </dl>
      </section>
    </div>
  );
}

export default OpportunitySummary;

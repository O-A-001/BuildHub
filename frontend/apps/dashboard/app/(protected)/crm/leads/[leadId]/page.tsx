"use client";

// Саҳифаи тафсилоти lead: хулоса, хоҳишҳо, таъинот, амалҳо ва таърихи ҳолат.
//
// *** ҲАМАИ ТУГМАҲО АЗ `allowed-actions` МЕОЯНД ***
// Ин саҳифа ҳеҷ ҷо намепурсад «оё ҳолат `qualified` аст?». Он рӯйхати амалҳо ва
// гузаришҳоро аз сервер мегирад ва танҳо ҳамонҳоро нишон медиҳад. Пас аз ҳар
// амали муваффақ, ҳам худи lead ва ҳам `allowed-actions` аз нав гирифта
// мешаванд: `row_version` ва рӯйхати амалҳо кӯҳна шудаанд.

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { LeadStatusHistoryItem } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmCurrency,
  CrmDataTable,
  CrmDateTime,
  CrmDecimal,
  CrmPagination,
  crmColors,
  useCompanyUserNames,
  useCrmDictionaries,
  useCrmError,
  type CrmColumn,
} from "../../../../features/crm/shared";
import { useQueryState } from "../../../../components/unit/useQueryState";
import { contactRoutes } from "../../../../features/crm/contacts/constants";
import { LEAD_PERMISSIONS, leadRoutes } from "../../../../features/crm/leads/constants";
import { LeadActions } from "../../../../features/crm/leads/LeadActions";
import { leadFeatureTags } from "../../../../features/crm/leads/LeadForm";
import { useContact } from "../../../../features/crm/contacts/hooks";
import {
  useLead,
  useLeadAllowedActions,
  useLeadHistory,
} from "../../../../features/crm/leads/hooks";
import { LeadShell } from "./LeadShell";

const PAGE_STATE = { tab: "overview", historyPage: 1 };
const HISTORY_PAGE_SIZE = 20;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(140px, 220px) 1fr", gap: 8 }}>
      <dt style={{ color: crmColors.textMuted, fontSize: 12 }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{children}</dd>
    </div>
  );
}

export default function CrmLeadDetailPage() {
  const params = useParams();
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  // `LeadSerializer` дар `assigned_to` ТАНҲО UUID медиҳад — бе ин луғат саҳифа
  // ба ҷои номи корманд сатри `83d1ed0d-…`-ро чоп мекард.
  const users = useCompanyUserNames(t("crm.common.none"));

  const rawId = params.leadId;
  const leadId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");

  const [state, setState] = useQueryState(PAGE_STATE);
  const [refreshToken, setRefreshToken] = useState(0);

  const leadQuery = useLead(leadId);
  const lead = leadQuery.data;
  // Номи муштарӣ — як дархости кӯтоҳ ва танҳо баъди омадани худи lead.
  // Хатои он ба саҳифа намебарояд: матн ба «Кушодани тамос» бармегардад.
  const contactQuery = useContact(lead?.contact ?? null);
  const allowed = useLeadAllowedActions(leadId, refreshToken);

  const historyPage =
    Number.isFinite(state.historyPage) && state.historyPage >= 1 ? state.historyPage : 1;
  const history = useLeadHistory(
    state.tab === "history" ? leadId : null,
    historyPage,
    HISTORY_PAGE_SIZE,
    refreshToken
  );

  const historyColumns: ReadonlyArray<CrmColumn<LeadStatusHistoryItem>> = [
    {
      key: "created_at",
      header: t("crm.common.createdAt"),
      render: (row) => <CrmDateTime value={row.created_at} mode="datetime" />,
    },
    {
      key: "from_status",
      header: t("crm.leads.history.from"),
      render: (row) =>
        row.from_status === ""
          ? t("crm.leads.history.initial")
          : dictionaries.label("LeadStatus", row.from_status),
    },
    {
      key: "to_status",
      header: t("crm.leads.history.to"),
      render: (row) => dictionaries.label("LeadStatus", row.to_status),
    },
    {
      key: "reason",
      header: t("crm.common.reason"),
      render: (row) => (row.reason === "" ? t("crm.common.none") : row.reason),
    },
    {
      key: "source",
      header: t("crm.leads.history.source"),
      hideOnMobile: true,
      render: (row) => dictionaries.label("CRMHistorySource", row.source),
    },
    {
      key: "actor_role",
      header: t("crm.leads.history.actor"),
      hideOnMobile: true,
      render: (row) => (row.actor_role === "" ? t("crm.common.unknown") : row.actor_role),
    },
  ];

  const features = lead === null ? [] : leadFeatureTags(lead.preferred_features);

  return (
    <LeadShell
      leadId={leadId}
      lead={lead}
      loading={leadQuery.loading}
      error={leadQuery.error}
      onRetry={leadQuery.reload}
      active={state.tab === "history" ? "history" : "overview"}
      actions={
        lead === null ? null : (
          <LeadActions
            lead={lead}
            allowed={allowed.data}
            loading={allowed.loading}
            onChanged={(next) => {
              leadQuery.setData(next);
              setRefreshToken((token) => token + 1);
            }}
          />
        )
      }
    >
      {lead === null ? null : state.tab === "history" ? (
        <section className="stack" style={{ gap: 12 }} aria-label={t("crm.leads.history.title")}>
          <CrmDataTable<LeadStatusHistoryItem>
            columns={historyColumns}
            rows={history.data?.results ?? []}
            rowKey={(row) => row.id}
            caption={t("crm.leads.history.title")}
            loading={history.loading}
            error={history.error === null ? null : errors.message(history.error)}
            onRetry={history.reload}
            emptyTitle={t("crm.leads.history.empty")}
            emptyHint={t("crm.leads.history.emptyHint")}
          />
          <CrmPagination
            page={historyPage}
            pageSize={HISTORY_PAGE_SIZE}
            count={history.data?.count ?? 0}
            onPageChange={(page) => setState({ historyPage: page })}
            disabled={history.loading}
            hideOnSinglePage
          />
        </section>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          <section aria-label={t("crm.leads.summary.customer")} className="stack" style={{ gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: 14 }}>{t("crm.leads.summary.customer")}</h2>
            <dl className="stack" style={{ gap: 6, margin: 0 }}>
              {/*
                Матни истинод НОМИ муштарӣ аст.

                `LeadSerializer` танҳо `contact`-и хом медиҳад, бинобар ин
                саҳифа матни умумии «Кушодани тамос»-ро мегузошт — ва саҳифаи
                lead ягона чизи муҳимтаринро, яъне номи муштариро, УМУМАН нишон
                намедод. Ҳамон камбудӣ дар `LeadForm` барои интихобкунандаи
                тамос аллакай баста шуда буд.
              */}
              <Row label={t("crm.leads.field.contact")}>
                <Link href={contactRoutes.detail(lead.contact)} className="crm-focusable">
                  {contactQuery.data?.display_name ?? t("crm.leads.openContact")}
                </Link>
              </Row>
              <Row label={t("crm.leads.field.source")}>
                {lead.source === null
                  ? t("crm.common.notSet")
                  : dictionaries.label("leadSource", lead.source)}
              </Row>
              <Row label={t("crm.leads.field.sourceDetail")}>
                {lead.source_detail === "" ? t("crm.common.notSet") : lead.source_detail}
              </Row>
              <Row label={t("crm.leads.field.campaignReference")}>
                {lead.campaign_reference === "" ? t("crm.common.notSet") : lead.campaign_reference}
              </Row>
              <Row label={t("crm.leads.field.temperature")}>
                {dictionaries.label("LeadTemperature", lead.temperature)}
              </Row>
            </dl>
          </section>

          <section aria-label={t("crm.leads.summary.preferences")} className="stack" style={{ gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: 14 }}>{t("crm.leads.summary.preferences")}</h2>
            <dl className="stack" style={{ gap: 6, margin: 0 }}>
              <Row label={t("crm.leads.column.budget")}>
                <CrmCurrency value={lead.estimated_budget_min} currency={lead.currency} />
                {" — "}
                <CrmCurrency value={lead.estimated_budget_max} currency={lead.currency} />
              </Row>
              <Row label={t("crm.leads.field.roomsMin")}>
                {lead.preferred_rooms_min ?? t("crm.common.notSet")}
                {" — "}
                {lead.preferred_rooms_max ?? t("crm.common.notSet")}
              </Row>
              <Row label={t("crm.leads.field.areaMin")}>
                <CrmDecimal value={lead.preferred_area_min} />
                {" — "}
                <CrmDecimal value={lead.preferred_area_max} />
              </Row>
              <Row label={t("crm.leads.field.priceMin")}>
                <CrmCurrency value={lead.preferred_price_min} currency={lead.currency} />
                {" — "}
                <CrmCurrency value={lead.preferred_price_max} currency={lead.currency} />
              </Row>
              <Row label={t("crm.leads.field.floorMin")}>
                {lead.preferred_floor_min ?? t("crm.common.notSet")}
                {" — "}
                {lead.preferred_floor_max ?? t("crm.common.notSet")}
              </Row>
              <Row label={t("crm.leads.field.location")}>
                {lead.preferred_location === "" ? t("crm.common.notSet") : lead.preferred_location}
              </Row>
              <Row label={t("crm.leads.field.features")}>
                {features.length === 0 ? t("crm.common.none") : features.join(", ")}
              </Row>
              <Row label={t("crm.leads.field.purchaseTimeline")}>
                {lead.purchase_timeline === ""
                  ? t("crm.common.notSet")
                  : dictionaries.label("PurchaseTimeline", lead.purchase_timeline)}
              </Row>
              <Row label={t("crm.leads.field.financingType")}>
                {lead.financing_type === ""
                  ? t("crm.common.notSet")
                  : dictionaries.label("FinancingType", lead.financing_type)}
              </Row>
            </dl>
          </section>

          <section aria-label={t("crm.leads.summary.assignment")} className="stack" style={{ gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: 14 }}>{t("crm.leads.summary.assignment")}</h2>
            <dl className="stack" style={{ gap: 6, margin: 0 }}>
              <Row label={t("crm.leads.field.assignedTo")}>{users.label(lead.assigned_to)}</Row>
              <Row label={t("crm.leads.field.team")}>
                {lead.team === null ? t("crm.common.none") : dictionaries.label("salesTeam", lead.team)}
              </Row>
              <Row label={t("crm.leads.field.score")}>{lead.score}</Row>
              <Row label={t("crm.leads.field.nextFollowUp")}>
                <CrmDateTime value={lead.next_follow_up_at} />
              </Row>
            </dl>
          </section>

          <section aria-label={t("crm.leads.summary.dates")} className="stack" style={{ gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: 14 }}>{t("crm.leads.summary.dates")}</h2>
            <dl className="stack" style={{ gap: 6, margin: 0 }}>
              <Row label={t("crm.common.createdAt")}>
                <CrmDateTime value={lead.created_at} />
              </Row>
              <Row label={t("crm.common.updatedAt")}>
                <CrmDateTime value={lead.updated_at} />
              </Row>
              <Row label={t("crm.leads.field.lostReason")}>
                {lead.lost_reason === null
                  ? t("crm.common.none")
                  : dictionaries.label("lostReason", lead.lost_reason)}
              </Row>
              <Row label={t("crm.leads.field.lostComment")}>
                {lead.lost_comment === "" ? t("crm.common.none") : lead.lost_comment}
              </Row>
            </dl>
          </section>

          {hasPermission(LEAD_PERMISSIONS.view) ? (
            <p style={{ margin: 0 }}>
              <Link
                href={leadRoutes.matching(leadId)}
                className="crm-focusable"
                // Коди амали backend — `match-units` (`POST /leads/{id}/match-units/`).
                data-testid="crm-action-match-units"
              >
                {t("crm.leads.openMatching")}
              </Link>
            </p>
          ) : null}
        </div>
      )}
    </LeadShell>
  );
}

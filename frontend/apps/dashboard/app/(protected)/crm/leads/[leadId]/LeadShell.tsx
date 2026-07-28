"use client";

// Қабати муштараки саҳифаҳои ЯК lead (умумӣ, таҳрир, хронология).
//
// Ҳамон сабабе, ки `ContactShell` дорад: сарлавҳа, роҳи ноншикаста, tab-ҳо ва
// ҳолатҳои «боркунӣ / ёфт нашуд / хато» набояд дар се саҳифа такрор шаванд.
//
// Нишонаи ҳолат МАТНи худро аз `useCrmDictionaries().label("LeadStatus", ...)`
// мегирад — ҳеҷ коди хом ба экран намеафтад.

import type { ReactNode } from "react";
import Link from "next/link";
import type { LeadDetail } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPermissionGuard,
  CrmPriorityBadge,
  CrmStatusBadge,
  crmColors,
  isNotFoundError,
  useCrmDictionaries,
  useCrmError,
} from "../../../../features/crm/shared";
import { LEAD_PERMISSIONS, leadRoutes } from "../../../../features/crm/leads/constants";

export type LeadTabKey = "overview" | "history" | "timeline" | "edit";

export interface LeadShellProps {
  leadId: string;
  lead: LeadDetail | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  active: LeadTabKey;
  actions?: ReactNode;
  title?: string;
  children: ReactNode;
}

export function LeadShell({
  leadId,
  lead,
  loading,
  error,
  onRetry,
  active,
  actions,
  title,
  children,
}: LeadShellProps) {
  const { t } = useLocale();
  const errors = useCrmError();
  const dictionaries = useCrmDictionaries();

  const leadTitle = lead === null ? "" : lead.title;
  const heading = title ?? (leadTitle === "" ? t("crm.leads.untitled") : leadTitle);

  const tabs: ReadonlyArray<{ key: LeadTabKey; label: string; href: string }> = [
    { key: "overview", label: t("crm.leads.tab.overview"), href: leadRoutes.detail(leadId) },
    { key: "history", label: t("crm.leads.tab.history"), href: `${leadRoutes.detail(leadId)}?tab=history` },
    { key: "timeline", label: t("crm.leads.tab.timeline"), href: leadRoutes.timeline(leadId) },
  ];

  return (
    <CrmPermissionGuard permission={LEAD_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={heading}
          backHref={leadRoutes.list}
          backLabel={t("crm.leads.backToList")}
          breadcrumbs={[
            { key: "list", label: t("crm.leads.title"), href: leadRoutes.list },
            { key: "detail", label: heading },
          ]}
          badges={
            lead === null ? null : (
              <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                <CrmStatusBadge
                  code={lead.status}
                  label={dictionaries.label("LeadStatus", lead.status)}
                />
                <CrmPriorityBadge
                  code={lead.priority}
                  label={dictionaries.label("LeadPriority", lead.priority)}
                />
              </span>
            )
          }
          actions={actions}
        />

        <nav aria-label={t("crm.leads.tabsLabel")}>
          <ul style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0, flexWrap: "wrap" }}>
            {tabs.map((tab) => (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  className="crm-focusable"
                  aria-current={tab.key === active ? "page" : undefined}
                  style={{
                    display: "inline-block",
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: `1px solid ${tab.key === active ? crmColors.accent : crmColors.border}`,
                    color: tab.key === active ? crmColors.accent : crmColors.text,
                    fontWeight: tab.key === active ? 600 : 400,
                  }}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {loading && lead === null ? <CrmLoadingState variant="panel" /> : null}

        {error !== null && isNotFoundError(error) ? (
          <CrmErrorState
            variant="notFound"
            title={t("crm.leads.notFound")}
            action={
              <Link href={leadRoutes.list} className="crm-focusable">
                {t("crm.leads.backToList")}
              </Link>
            }
          />
        ) : error !== null ? (
          <CrmErrorState
            message={errors.message(error)}
            requestId={errors.requestId(error)}
            onRetry={onRetry}
          />
        ) : null}

        {lead !== null ? children : null}
      </div>
    </CrmPermissionGuard>
  );
}

export default LeadShell;

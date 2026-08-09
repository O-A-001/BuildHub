"use client";

// Решаи модули таъминот — обзор: пайвандҳо ба бахшҳо ва сабтҳои охирин.
// Ҳамаи рақамҳо/сатрҳо аз сервер; ин ҷо ҳеҷ ҷамъбандии клиентӣ нест.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { Paginated } from "@buildhub/types";
import type { PurchaseOrder, PurchaseRequest } from "@buildhub/types/src/procurement";
import { useLocale } from "../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementStatusBadge,
  panelStyle,
  procurementRoutes,
  shortId,
  useProcurementError,
  useProcurementQuery,
} from "../../features/procurement";

function SectionLinks() {
  const { t } = useLocale();
  const links = [
    { href: procurementRoutes.suppliers, label: t("procurement.suppliers.title") },
    {
      href: procurementRoutes.supplierContracts,
      label: t("procurement.suppliers.contracts.title"),
    },
    { href: procurementRoutes.requests, label: t("procurement.requests.title") },
    { href: procurementRoutes.rfqs, label: t("procurement.rfq.title") },
    { href: procurementRoutes.orders, label: t("procurement.orders.title") },
    { href: procurementRoutes.deliveries, label: t("procurement.deliveries.title") },
    { href: procurementRoutes.analytics, label: t("procurement.common.analyticsTitle") },
  ];

  return (
    <nav aria-label={t("procurement.common.moduleTitle")}>
      <ul
        style={{
          margin: 0,
          padding: 0,
          listStyle: "none",
          display: "grid",
          gap: 12,
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        {links.map((link) => (
          <li key={link.href} style={{ ...panelStyle, padding: 16 }}>
            <Link
              href={link.href}
              className="bhp-focusable"
              style={{ fontWeight: 700, fontSize: 15 }}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function RecentRequests() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useProcurementError();
  const recent = useProcurementQuery<Paginated<PurchaseRequest>>(
    () => client.procurement.purchaseRequests.list({ page_size: 5 }),
    { deps: [] }
  );

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.requests.title")}</h2>
        <Link href={procurementRoutes.requests} className="bhp-focusable" style={{ fontSize: 13 }}>
          {t("procurement.common.viewAll")}
        </Link>
      </div>
      {recent.loading ? <ProcurementLoadingState rows={3} /> : null}
      {recent.error !== null && recent.error !== undefined ? (
        <ProcurementErrorState
          compact
          message={errors.message(recent.error)}
          requestId={errors.requestId(recent.error)}
          onRetry={recent.reload}
        />
      ) : null}
      {!recent.loading && recent.error === null ? (
        (recent.data?.results ?? []).length === 0 ? (
          <ProcurementEmptyState compact title={t("procurement.requests.emptyTitle")} hint="" />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 8 }}>
            {(recent.data?.results ?? []).map((request) => (
              <li key={request.id} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <Link
                  href={procurementRoutes.request(request.id)}
                  className="bhp-focusable"
                  style={{ fontWeight: 600 }}
                >
                  {request.number === "" ? shortId(request.id) : request.number}
                </Link>
                <ProcurementStatusBadge
                  code={request.status}
                  namespace={PROCUREMENT_NAMESPACES.requestStatus}
                />
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.requests.field.totalEstimated")}: ${request.total_estimated}`}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

function RecentOrders() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useProcurementError();
  const recent = useProcurementQuery<Paginated<PurchaseOrder>>(
    () => client.procurement.purchaseOrders.list({ page_size: 5 }),
    { deps: [] }
  );

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.orders.title")}</h2>
        <Link href={procurementRoutes.orders} className="bhp-focusable" style={{ fontSize: 13 }}>
          {t("procurement.common.viewAll")}
        </Link>
      </div>
      {recent.loading ? <ProcurementLoadingState rows={3} /> : null}
      {recent.error !== null && recent.error !== undefined ? (
        <ProcurementErrorState
          compact
          message={errors.message(recent.error)}
          requestId={errors.requestId(recent.error)}
          onRetry={recent.reload}
        />
      ) : null}
      {!recent.loading && recent.error === null ? (
        (recent.data?.results ?? []).length === 0 ? (
          <ProcurementEmptyState compact title={t("procurement.orders.emptyTitle")} hint="" />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 8 }}>
            {(recent.data?.results ?? []).map((order) => (
              <li key={order.id} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <Link
                  href={procurementRoutes.order(order.id)}
                  className="bhp-focusable"
                  style={{ fontWeight: 600 }}
                >
                  {order.number === "" ? shortId(order.id) : order.number}
                </Link>
                <ProcurementStatusBadge
                  code={order.status}
                  namespace={PROCUREMENT_NAMESPACES.orderStatus}
                />
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.orders.field.totalAmount")}: ${order.total_amount} ${order.currency}`}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

function ProcurementHomeContent() {
  const { t } = useLocale();

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.common.moduleTitle")}
        subtitle={t("procurement.common.moduleSubtitle")}
        breadcrumbs={[{ label: t("procurement.common.moduleTitle") }]}
      />

      <SectionLinks />

      <div
        style={{
          display: "grid",
          gap: 16,
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
        }}
      >
        <RecentRequests />
        <RecentOrders />
      </div>
    </div>
  );
}

export default function ProcurementHomePage() {
  return (
    <ProcurementGuard>
      <ProcurementHomeContent />
    </ProcurementGuard>
  );
}

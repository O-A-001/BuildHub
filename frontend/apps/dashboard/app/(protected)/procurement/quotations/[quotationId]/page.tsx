"use client";

// Тафсилоти нархномаи таъминкунанда — танҳо хониш; `line_total`/`total` аз
// сервер.

import Link from "next/link";
import { useParams } from "next/navigation";
import type { SupplierQuotationLine } from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementErrorState,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementStatusBadge,
  ProcurementTable,
  dateText,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  procurementRoutes,
  shortId,
  useProcurementError,
  useQuotation,
  type ProcurementColumn,
} from "../../../../features/procurement";

function QuotationDetailContent({ quotationId }: { quotationId: string }) {
  const { t } = useLocale();
  const errors = useProcurementError();
  const detail = useQuotation(quotationId);

  const quotation = detail.data;

  if (detail.loading && quotation === null) return <ProcurementLoadingState rows={6} />;

  if (quotation === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const lineColumns: ReadonlyArray<ProcurementColumn<SupplierQuotationLine>> = [
    {
      key: "rfq_line",
      header: t("procurement.deliveries.line.orderLine"),
      render: (row) => shortId(row.rfq_line),
    },
    {
      key: "quantity",
      header: t("procurement.requests.line.quantity"),
      numeric: true,
      render: (row) => row.quantity,
    },
    {
      key: "unit_price",
      header: t("procurement.quotations.line.unitPrice"),
      numeric: true,
      render: (row) => row.unit_price,
    },
    {
      key: "discount_percent",
      header: t("procurement.quotations.line.discountPercent"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.discount_percent,
    },
    {
      key: "line_total",
      header: t("procurement.quotations.line.lineTotal"),
      numeric: true,
      render: (row) => row.line_total,
    },
    {
      key: "awarded_quantity",
      header: t("procurement.rfq.field.awardedQuantity"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.awarded_quantity,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={quotation.quotation_number}
        subtitle={t("procurement.quotations.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.rfq.title"), href: procurementRoutes.rfqs },
          { label: quotation.quotation_number },
        ]}
        backHref={procurementRoutes.rfq(quotation.rfq)}
        badges={
          <ProcurementStatusBadge
            code={quotation.status}
            namespace={PROCUREMENT_NAMESPACES.quotationStatus}
          />
        }
        meta={
          <>
            <span>
              {`${t("procurement.quotations.field.quoteDate")}: ${dateText(quotation.quote_date)}`}
            </span>
            <span>
              {`${t("procurement.quotations.field.validUntil")}: ${dateText(
                quotation.valid_until,
                t("procurement.common.notSet")
              )}`}
            </span>
            <span>
              {`${t("procurement.quotations.field.deliveryDays")}: ${
                quotation.delivery_days === null
                  ? t("procurement.common.notSet")
                  : String(quotation.delivery_days)
              }`}
            </span>
            <span>{`${t("procurement.quotations.field.taxPercent")}: ${quotation.tax_percent}`}</span>
          </>
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
        <ProcurementTable
          caption={t("procurement.common.lines")}
          columns={lineColumns}
          rows={quotation.lines}
          rowKey={(row) => row.id}
        />
        <p style={{ margin: 0, fontSize: 14, fontWeight: 700, textAlign: "right" }}>
          {`${t("procurement.quotations.field.total")}: ${quotation.total} ${quotation.currency}`}
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.common.serverTotalsHint")}
        </p>
      </section>

      <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
        <Link href={procurementRoutes.comparison(quotation.rfq)} className="bhp-focusable">
          {t("procurement.rfq.action.comparison")}
        </Link>
        <Link href={procurementRoutes.supplier(quotation.supplier)} className="bhp-focusable">
          {t("procurement.quotations.field.supplier")}
        </Link>
      </div>
    </div>
  );
}

export default function ProcurementQuotationDetailPage() {
  const params = useParams();
  const raw = params.quotationId;
  const quotationId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <QuotationDetailContent quotationId={quotationId} />
    </ProcurementGuard>
  );
}
